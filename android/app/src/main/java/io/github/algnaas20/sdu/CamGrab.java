package io.github.algnaas20.sdu;

import android.graphics.SurfaceTexture;
import android.media.Image;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaFormat;
import android.opengl.EGL14;
import android.opengl.EGLConfig;
import android.opengl.EGLContext;
import android.opengl.EGLDisplay;
import android.opengl.EGLSurface;
import android.opengl.GLES11Ext;
import android.opengl.GLES20;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.SystemClock;
import android.util.Log;
import android.view.Surface;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;

/**
 * A few pictures of the camera's own stream, one after the other and as large as the camera makes them, and of each only the
 * part he looks at. A recorder's stills are small (704 x 576 of a camera of 3840 x 2160), and a TV does not let anybody read what
 * its video chip has put on the screen (TCL G05: one green area); so the stream is opened once more, for a few seconds, and
 * decoded into a texture, or by Android's own decoder where the chip does not do that. A chip that is busy with other cameras
 * gives three pictures and then none: nobody else may be using it. Blocks the thread that calls it.
 */
final class CamGrab implements CamStream.Opened, CamFrames.Taker, AutoCloseable {
    interface Taker {
        /** One picture, a point a number (ARGB). False: that was enough. */
        boolean picture(int[] points, int wide, int high);
    }

    private static final int WAIT_US = 20_000;
    private static final int CAME_MS = 500;
    /** Pictures that follow each other at once are nearly the same picture, noise and all. */
    private static final int EVERY = 2;
    private static final String PLACE = "attribute vec2 at;varying vec2 on;void main(){on=at*.5+.5;gl_Position=vec4(at,0.,1.);}";
    private static final String PART = "#extension GL_OES_EGL_image_external : require\n"
            + "precision highp float;varying vec2 on;uniform samplerExternalOES all;uniform mat4 turn;uniform vec4 part;"
            + "void main(){vec2 p=part.xy+on*part.zw;gl_FragColor=vec4(texture2D(all,(turn*vec4(p.x,1.-p.y,0.,1.)).xy).rgb,1.);}";

    private final double x;
    private final double y;
    private final double times;
    private final int most;
    /** By the TV's video chip, or by the processor. */
    private final boolean chip;
    private final Taker taker;
    private final long until;
    private final Semaphore came = new Semaphore(0);
    private final float[] turn = new float[16];
    private final int[] names = new int[3];
    private final FloatBuffer corners = ByteBuffer.allocateDirect(32).order(ByteOrder.nativeOrder()).asFloatBuffer();
    private final HandlerThread thread = new HandlerThread("sdu-camera-grab");
    private CamStream stream;
    private String kind;
    private EGLDisplay display;
    private EGLContext context;
    private EGLSurface target;
    private int program;
    private SurfaceTexture texture;
    private Surface into;
    private MediaCodec codec;
    private int wide;
    private int high;
    private int count;
    private boolean enough;
    private int[] points;
    /** Where the part begins, and whether its light uses all numbers there are. */
    private int fromLeft;
    private int fromTop;
    private boolean full;
    private ByteBuffer bytes;

    /** most: no more points beside each other than this. */
    private CamGrab(double x, double y, double times, int most, int longestMs, boolean chip, Taker taker) {
        this.x = x;
        this.y = y;
        this.times = Math.max(1, times);
        this.most = most;
        this.chip = chip;
        this.taker = taker;
        until = SystemClock.elapsedRealtime() + longestMs;
    }

    /** The middle (0 to 1 each way) and how many times larger. Comes back when the taker has enough, or after so long. */
    static void take(CamStore.Recorder at, int channel, double x, double y, double times, int most, int longestMs, boolean chip,
            Taker taker) throws IOException {
        try (CamStream live = CamStream.live(at, channel, true);
                CamGrab grab = new CamGrab(x, y, times, most, longestMs, chip, taker)) {
            grab.stream = live;
            try {
                live.run(grab);
            } catch (IOException ended) {
                if (!grab.enough) {
                    throw ended;
                }
            }
        }
    }

    @Override
    public CamFrames opened(boolean hevc, byte[] setup) {
        kind = hevc ? MediaFormat.MIMETYPE_VIDEO_HEVC : MediaFormat.MIMETYPE_VIDEO_AVC;
        return new CamFrames(hevc, setup, this);
    }

    private void end() {
        enough = true;
        stream.close();
    }

    @Override
    public void picture(byte[] data, int length, long timeUs, boolean key) {
        if (enough) {
            return;
        }
        if (SystemClock.elapsedRealtime() > until) {
            end();
            return;
        }
        try {
            if (codec == null) {
                open();
            }
            int at = codec.dequeueInputBuffer(WAIT_US);
            while (at < 0) {
                draw();
                if (enough || SystemClock.elapsedRealtime() > until) {
                    return;
                }
                at = codec.dequeueInputBuffer(WAIT_US);
            }
            ByteBuffer room = codec.getInputBuffer(at);
            room.clear();
            room.put(data, 0, length);
            codec.queueInputBuffer(at, 0, length, timeUs, key ? MediaCodec.BUFFER_FLAG_KEY_FRAME : 0);
            draw();
        } catch (IOException | RuntimeException broken) {
            Log.w("SDU", "Clearer picture: " + broken);
            end();
        }
    }

    /** What has come out of the decoder meanwhile. */
    private void draw() {
        MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
        for (int at = codec.dequeueOutputBuffer(info, 0); at != MediaCodec.INFO_TRY_AGAIN_LATER && !enough; at = codec.dequeueOutputBuffer(info, 0)) {
            if (at == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                sizes(codec.getOutputFormat());
            }
            if (at < 0) {
                continue;
            }
            boolean wanted = count++ % EVERY == 0;
            if (!chip) {
                Image image = wanted ? codec.getOutputImage(at) : null;
                if (image != null) {
                    read(image);
                    image.close();
                }
                codec.releaseOutputBuffer(at, false);
                if (image != null && !taker.picture(points, wide, high)) {
                    end();
                }
                continue;
            }
            codec.releaseOutputBuffer(at, wanted);
            if (wanted && waited() && !taker.picture(read(), wide, high)) {
                end();
            }
        }
    }

    private boolean waited() {
        try {
            return came.tryAcquire(CAME_MS, TimeUnit.MILLISECONDS);
        } catch (InterruptedException end) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    private void sizes(MediaFormat format) {
        boolean cut = format.containsKey("crop-right") && format.containsKey("crop-bottom");
        int fullWide = cut ? format.getInteger("crop-right") - format.getInteger("crop-left") + 1 : format.getInteger(MediaFormat.KEY_WIDTH);
        int fullHigh = cut ? format.getInteger("crop-bottom") - format.getInteger("crop-top") + 1 : format.getInteger(MediaFormat.KEY_HEIGHT);
        double part = 1 / times;
        double left = Math.max(0, Math.min(1 - part, x - part / 2));
        double top = Math.max(0, Math.min(1 - part, y - part / 2));
        // Point for point as the camera made it, unless that is more than anybody can use.
        double less = Math.min(1, most / (fullWide * part));
        wide = Math.max(16, (int) Math.round(fullWide * part * less));
        high = Math.max(16, (int) Math.round(fullHigh * part * less));
        points = new int[wide * high];
        if (!chip) {
            fromLeft = (int) Math.round(left * fullWide);
            fromTop = (int) Math.round(top * fullHigh);
            full = format.containsKey(MediaFormat.KEY_COLOR_RANGE)
                    && format.getInteger(MediaFormat.KEY_COLOR_RANGE) == MediaFormat.COLOR_RANGE_FULL;
            return;
        }
        bytes = ByteBuffer.allocateDirect(wide * high * 4).order(ByteOrder.LITTLE_ENDIAN);
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, names[1]);
        GLES20.glTexImage2D(GLES20.GL_TEXTURE_2D, 0, GLES20.GL_RGBA, wide, high, 0, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, null);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_NEAREST);
        GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, names[2]);
        GLES20.glFramebufferTexture2D(GLES20.GL_FRAMEBUFFER, GLES20.GL_COLOR_ATTACHMENT0, GLES20.GL_TEXTURE_2D, names[1], 0);
        GLES20.glUniform4f(GLES20.glGetUniformLocation(program, "part"), (float) left, (float) top, (float) part, (float) part);
        GLES20.glViewport(0, 0, wide, high);
    }

    private int[] read() {
        texture.updateTexImage();
        texture.getTransformMatrix(turn);
        GLES20.glUniformMatrix4fv(GLES20.glGetUniformLocation(program, "turn"), 1, false, turn, 0);
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4);
        bytes.rewind();
        GLES20.glReadPixels(0, 0, wide, high, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, bytes);
        bytes.rewind();
        // Red comes first; a colour of Android begins with how solid it is, then red, green, blue.
        bytes.asIntBuffer().get(points);
        for (int at = 0; at < points.length; at++) {
            int point = points[at];
            points[at] = 0xFF000000 | (point & 255) << 16 | point & 0xFF00 | point >> 16 & 255;
        }
        return points;
    }

    /** The same out of the planes of Android's decoder: light, and two colours of half the size (BT.709). */
    private void read(Image image) {
        Image.Plane[] planes = image.getPlanes();
        ByteBuffer light = planes[0].getBuffer();
        ByteBuffer blues = planes[1].getBuffer();
        ByteBuffer reds = planes[2].getBuffer();
        double step = Math.max(1, image.getCropRect().width() / times / wide);
        for (int y = 0, at = 0; y < high; y++) {
            int down = Math.min(image.getHeight() - 1, fromTop + (int) (y * step));
            int line = down * planes[0].getRowStride();
            int tints = down / 2 * planes[1].getRowStride();
            for (int x = 0; x < wide; x++, at++) {
                int across = Math.min(image.getWidth() - 1, fromLeft + (int) (x * step));
                float shade = light.get(line + across * planes[0].getPixelStride()) & 255;
                shade = full ? shade : (shade - 16) * 1.1644f;
                int tint = tints + across / 2 * planes[1].getPixelStride();
                float blue = ((blues.get(tint) & 255) - 128) * (full ? 1 : 1.1384f);
                float red = ((reds.get(tint) & 255) - 128) * (full ? 1 : 1.1384f);
                points[at] = 0xFF000000 | held(shade + 1.5748f * red) << 16 | held(shade - .1873f * blue - .4681f * red) << 8
                        | held(shade + 1.8556f * blue);
            }
        }
    }

    private static int held(float value) {
        return (int) Math.max(0, Math.min(255, value));
    }

    private void open() throws IOException {
        MediaFormat format = MediaFormat.createVideoFormat(kind, 3840, 2160);
        format.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 3 * 1024 * 1024);
        if (!chip) {
            String name = CamPlayer.plain(kind);
            if (name == null) {
                throw new IOException("Android has no decoder of its own for this");
            }
            format.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible);
            codec = MediaCodec.createByCodecName(name);
            codec.configure(format, null, null, 0);
            codec.start();
            return;
        }
        display = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY);
        int[] version = new int[2];
        must(EGL14.eglInitialize(display, version, 0, version, 1));
        EGLConfig[] found = new EGLConfig[1];
        int[] some = new int[1];
        must(EGL14.eglChooseConfig(display, new int[] {EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8,
                EGL14.EGL_SURFACE_TYPE, EGL14.EGL_PBUFFER_BIT, EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT, EGL14.EGL_NONE},
                0, found, 0, 1, some, 0) && some[0] > 0);
        context = EGL14.eglCreateContext(display, found[0], EGL14.EGL_NO_CONTEXT,
                new int[] {EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE}, 0);
        target = EGL14.eglCreatePbufferSurface(display, found[0], new int[] {EGL14.EGL_WIDTH, 16, EGL14.EGL_HEIGHT, 16, EGL14.EGL_NONE}, 0);
        must(EGL14.eglMakeCurrent(display, target, target, context));
        program = GLES20.glCreateProgram();
        for (int kindOf : new int[] {GLES20.GL_VERTEX_SHADER, GLES20.GL_FRAGMENT_SHADER}) {
            int shader = GLES20.glCreateShader(kindOf);
            GLES20.glShaderSource(shader, kindOf == GLES20.GL_VERTEX_SHADER ? PLACE : PART);
            GLES20.glCompileShader(shader);
            GLES20.glAttachShader(program, shader);
        }
        GLES20.glLinkProgram(program);
        GLES20.glUseProgram(program);
        corners.put(new float[] {-1, -1, 1, -1, -1, 1, 1, 1}).position(0);
        int at = GLES20.glGetAttribLocation(program, "at");
        GLES20.glEnableVertexAttribArray(at);
        GLES20.glVertexAttribPointer(at, 2, GLES20.GL_FLOAT, false, 0, corners);
        GLES20.glGenTextures(2, names, 0);
        GLES20.glGenFramebuffers(1, names, 2);
        GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, names[0]);
        texture = new SurfaceTexture(names[0]);
        GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR);
        GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR);
        thread.start();
        texture.setOnFrameAvailableListener(one -> came.release(), new Handler(thread.getLooper()));
        into = new Surface(texture);
        codec = MediaCodec.createDecoderByType(kind);
        codec.configure(format, into, null, 0);
        codec.start();
    }

    private static void must(boolean done) {
        if (!done) {
            throw new IllegalStateException("No room to paint: " + EGL14.eglGetError());
        }
    }

    @Override
    public void close() {
        if (codec != null) {
            codec.release();
        }
        if (into != null) {
            into.release();
            texture.release();
        }
        if (thread.isAlive()) {
            thread.quit();
        }
        if (display != null) {
            EGL14.eglMakeCurrent(display, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT);
            if (target != null) {
                EGL14.eglDestroySurface(display, target);
            }
            if (context != null) {
                EGL14.eglDestroyContext(display, context);
            }
            EGL14.eglReleaseThread();
        }
    }
}
