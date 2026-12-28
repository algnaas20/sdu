package io.github.algnaas20.sdu;

import android.graphics.Rect;
import android.graphics.SurfaceTexture;
import android.media.Image;
import android.media.MediaFormat;
import android.opengl.EGL14;
import android.opengl.EGLConfig;
import android.opengl.EGLContext;
import android.opengl.EGLDisplay;
import android.opengl.EGLSurface;
import android.opengl.GLES20;
import android.view.Surface;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;

/**
 * Draws the small pictures of a camera itself: a little crisper than they come, and with round corners. They come from the
 * TV's video chip through a texture, which costs the processor next to nothing and needs no layer for films; or from
 * Android's own decoder, in the colours the camera sent. One thread only: the one that made it.
 */
final class CamPaint implements AutoCloseable {
    private static final String PLACE = "attribute vec2 at;varying vec2 on;void main(){on=at*.5+.5;gl_Position=vec4(at,0.,1.);}";
    private static final String COLOUR = "precision highp float;varying vec2 on;uniform sampler2D light,blue,red;"
            // How much of each plane is picture, one point of the light plane, the size on the TV, and its corners.
            + "uniform vec2 lit,tinted,one,size;uniform float round,low,high,wide;uniform vec4 mixes;"
            + "float y(vec2 p){return texture2D(light,p).r;}"
            + "void main(){vec2 up=vec2(on.x,1.-on.y);vec2 p=min(up*lit,lit-one);"
            + "float c=y(p),l=y(p-vec2(one.x,0.)),r=y(p+vec2(one.x,0.)),t=y(p-vec2(0.,one.y)),b=y(p+vec2(0.,one.y));"
            // Crisper, but never beyond what stands beside it: no bright seams.
            + "float least=min(c,min(min(l,r),min(t,b))),most=max(c,max(max(l,r),max(t,b)));"
            + "c=clamp(c+(c-(l+r+t+b)*.25)*1.1,least-.02,most+.02);"
            + "float v=(c-low)*high;vec2 q=min(up*tinted,tinted-one);"
            + "float u=(texture2D(blue,q).r-.502)*wide,w=(texture2D(red,q).r-.502)*wide;"
            + "vec3 rgb=clamp(vec3(v+mixes.x*w,v-mixes.y*u-mixes.z*w,v+mixes.w*u),0.,1.);"
            + "vec2 d=abs(on-.5)*size-(size*.5-round);float a=clamp(round+.5-length(max(d,0.)),0.,1.);"
            + "gl_FragColor=vec4(rgb*a,a);}";

    private static final String CHIP = "#extension GL_OES_EGL_image_external : require\n"
            + "precision highp float;varying vec2 on;uniform samplerExternalOES all;uniform mat4 turn;uniform vec2 one,size;"
            + "uniform float round;"
            + "vec3 c(vec2 p){return texture2D(all,(turn*vec4(clamp(p,one,1.-one),0.,1.)).xy).rgb;}"
            + "void main(){vec3 m=c(on),l=c(on-vec2(one.x,0.)),r=c(on+vec2(one.x,0.)),t=c(on-vec2(0.,one.y)),b=c(on+vec2(0.,one.y));"
            + "vec3 least=min(m,min(min(l,r),min(t,b))),most=max(m,max(max(l,r),max(t,b)));"
            + "vec3 rgb=clamp(clamp(m+(m-(l+r+t+b)*.25)*1.1,least-.02,most+.02),0.,1.);"
            + "vec2 d=abs(on-.5)*size-(size*.5-round);float a=clamp(round+.5-length(max(d,0.)),0.,1.);"
            + "gl_FragColor=vec4(rgb*a,a);}";

    private final EGLDisplay display;
    private final EGLContext context;
    private final EGLSurface target;
    private final int program;
    private final int[] textures = new int[3];
    private final int[] wides = new int[3];
    private final int[] highs = new int[3];
    private final ByteBuffer[] rows = new ByteBuffer[3];
    private final float round;
    /** Kept as long as it is painted with: OpenGL only knows where it lies, and once Java throws it away nothing is drawn any
     *  more, a black camera that says it is live. */
    private final FloatBuffer corners = ByteBuffer.allocateDirect(32).order(ByteOrder.nativeOrder()).asFloatBuffer();

    /** What the chip draws into; null when the pictures come from Android's own decoder. */
    private final SurfaceTexture chip;
    private final float[] turn = new float[16];

    /** round: the corner in pixels of a page 1920 wide. */
    CamPaint(Surface surface, float round, SurfaceTexture chip) {
        this.round = round;
        this.chip = chip;
        display = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY);
        int[] version = new int[2];
        must(EGL14.eglInitialize(display, version, 0, version, 1));
        EGLConfig[] found = new EGLConfig[1];
        int[] count = new int[1];
        must(EGL14.eglChooseConfig(display, new int[] {EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8,
                EGL14.EGL_ALPHA_SIZE, 8, EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT, EGL14.EGL_NONE}, 0, found, 0, 1,
                count, 0) && count[0] > 0);
        context = EGL14.eglCreateContext(display, found[0], EGL14.EGL_NO_CONTEXT,
                new int[] {EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE}, 0);
        must(context != EGL14.EGL_NO_CONTEXT);
        EGLSurface made = EGL14.EGL_NO_SURFACE;
        try {
            made = EGL14.eglCreateWindowSurface(display, found[0], surface, new int[] {EGL14.EGL_NONE}, 0);
        } catch (IllegalArgumentException gone) {
            // The surface left meanwhile.
        }
        target = made;
        if (target == EGL14.EGL_NO_SURFACE || !EGL14.eglMakeCurrent(display, target, target, context)) {
            close();
            must(false);
        }
        program = GLES20.glCreateProgram();
        part(GLES20.GL_VERTEX_SHADER, PLACE);
        part(GLES20.GL_FRAGMENT_SHADER, chip == null ? COLOUR : CHIP);
        GLES20.glLinkProgram(program);
        int[] linked = new int[1];
        GLES20.glGetProgramiv(program, GLES20.GL_LINK_STATUS, linked, 0);
        if (linked[0] == 0) {
            String why = GLES20.glGetProgramInfoLog(program);
            close();
            throw new IllegalStateException("Cameras cannot be painted: " + why);
        }
        GLES20.glUseProgram(program);
        corners.put(new float[] {-1, -1, 1, -1, -1, 1, 1, 1}).position(0);
        int at = GLES20.glGetAttribLocation(program, "at");
        GLES20.glEnableVertexAttribArray(at);
        GLES20.glVertexAttribPointer(at, 2, GLES20.GL_FLOAT, false, 0, corners);
        GLES20.glGenTextures(3, textures, 0);
        if (chip != null) {
            GLES20.glActiveTexture(GLES20.GL_TEXTURE0);
            try {
                chip.attachToGLContext(textures[0]);
            } catch (RuntimeException refused) {
                close();
                throw new IllegalStateException("No texture for the video chip: " + refused.getMessage());
            }
            return;
        }
        GLES20.glPixelStorei(GLES20.GL_UNPACK_ALIGNMENT, 1);
        String[] names = {"light", "blue", "red"};
        for (int plane = 0; plane < 3; plane++) {
            GLES20.glActiveTexture(GLES20.GL_TEXTURE0 + plane);
            GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, textures[plane]);
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR);
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR);
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE);
            GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE);
            GLES20.glUniform1i(GLES20.glGetUniformLocation(program, names[plane]), plane);
        }
    }

    private static void must(boolean done) {
        if (!done) {
            throw new IllegalStateException("Cameras cannot be painted: " + EGL14.eglGetError());
        }
    }

    private void part(int kind, String source) {
        int shader = GLES20.glCreateShader(kind);
        GLES20.glShaderSource(shader, source);
        GLES20.glCompileShader(shader);
        GLES20.glAttachShader(program, shader);
        GLES20.glDeleteShader(shader);
    }

    private int of(String name) {
        return GLES20.glGetUniformLocation(program, name);
    }

    /** What the camera says of its colours: the range of the light and which red, green and blue. */
    void colours(MediaFormat format) {
        if (chip != null) {
            GLES20.glUniform2f(of("one"), 1f / format.getInteger(MediaFormat.KEY_WIDTH), 1f / format.getInteger(MediaFormat.KEY_HEIGHT));
            return;
        }
        boolean full = format.containsKey(MediaFormat.KEY_COLOR_RANGE)
                && format.getInteger(MediaFormat.KEY_COLOR_RANGE) == MediaFormat.COLOR_RANGE_FULL;
        boolean old = format.containsKey(MediaFormat.KEY_COLOR_STANDARD)
                && format.getInteger(MediaFormat.KEY_COLOR_STANDARD) != MediaFormat.COLOR_STANDARD_BT709;
        GLES20.glUniform1f(of("low"), full ? 0 : 16 / 255f);
        GLES20.glUniform1f(of("high"), full ? 1 : 255 / 219f);
        GLES20.glUniform1f(of("wide"), full ? 1 : 255 / 224f);
        if (old) {
            GLES20.glUniform4f(of("mixes"), 1.402f, .3441f, .7141f, 1.772f);
        } else {
            GLES20.glUniform4f(of("mixes"), 1.5748f, .1873f, .4681f, 1.8556f);
        }
    }

    void picture(Image image) {
        Rect crop = image.getCropRect();
        for (int plane = 0; plane < 3; plane++) {
            load(plane, image.getPlanes()[plane], plane == 0 ? image.getHeight() : (image.getHeight() + 1) / 2);
        }
        GLES20.glUniform2f(of("one"), 1f / wides[0], 1f / highs[0]);
        GLES20.glUniform2f(of("lit"), crop.right / (float) wides[0], crop.bottom / (float) highs[0]);
        GLES20.glUniform2f(of("tinted"), crop.right / 2f / wides[1], crop.bottom / 2f / highs[1]);
        draw();
    }

    /** The picture the chip has put into the texture. */
    void picture() {
        chip.updateTexImage();
        chip.getTransformMatrix(turn);
        GLES20.glUniformMatrix4fv(of("turn"), 1, false, turn, 0);
        draw();
    }

    /** This one is not drawn; the chip gets its room back. */
    void leaveOut() {
        chip.updateTexImage();
    }

    /** Nothing is to be seen in what was drawn last: one colour from side to side, which no camera sends. */
    boolean plain() {
        int[] size = size();
        ByteBuffer line = ByteBuffer.allocateDirect(size[0] * 4);
        for (int part = 1; part < 6; part++) {
            GLES20.glReadPixels(0, size[1] * part / 6, size[0], 1, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, line);
            int least = 255;
            int most = 0;
            for (int at = 1; at < size[0] * 4; at += 4) {
                least = Math.min(least, line.get(at) & 255);
                most = Math.max(most, line.get(at) & 255);
            }
            if (most - least > 8) {
                return false;
            }
        }
        return true;
    }

    void show() {
        EGL14.eglSwapBuffers(display, target);
    }

    private int[] size() {
        int[] size = new int[2];
        EGL14.eglQuerySurface(display, target, EGL14.EGL_WIDTH, size, 0);
        EGL14.eglQuerySurface(display, target, EGL14.EGL_HEIGHT, size, 1);
        return size;
    }

    private void draw() {
        int[] size = size();
        GLES20.glViewport(0, 0, size[0], size[1]);
        GLES20.glUniform2f(of("size"), size[0], size[1]);
        GLES20.glUniform1f(of("round"), round);
        // Nothing of the picture before is needed; and it is handed over whole: some TVs (PowerVR, TCL G10) show a picture
        // while parts of it are still being painted, as black squares.
        GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT);
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4);
        GLES20.glFinish();
    }

    private void load(int plane, Image.Plane from, int high) {
        // Two colours may lie side by side: the first of each pair is this one.
        boolean pairs = from.getPixelStride() == 2;
        int wide = from.getRowStride() / (pairs ? 2 : 1);
        int kind = pairs ? GLES20.GL_LUMINANCE_ALPHA : GLES20.GL_LUMINANCE;
        ByteBuffer bytes = from.getBuffer();
        int whole = from.getRowStride() * high;
        ByteBuffer row = rows[plane];
        if (row == null || row.capacity() != whole) {
            row = ByteBuffer.allocateDirect(whole);
            rows[plane] = row;
        }
        // The last row may end with its last point.
        row.clear();
        if (bytes.remaining() > whole) {
            bytes.limit(bytes.position() + whole);
        }
        row.put(bytes).position(0);
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0 + plane);
        if (wides[plane] != wide || highs[plane] != high) {
            wides[plane] = wide;
            highs[plane] = high;
            GLES20.glTexImage2D(GLES20.GL_TEXTURE_2D, 0, kind, wide, high, 0, kind, GLES20.GL_UNSIGNED_BYTE, row);
        } else {
            GLES20.glTexSubImage2D(GLES20.GL_TEXTURE_2D, 0, 0, 0, wide, high, kind, GLES20.GL_UNSIGNED_BYTE, row);
        }
    }

    @Override
    public void close() {
        EGL14.eglMakeCurrent(display, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT);
        if (target != null && target != EGL14.EGL_NO_SURFACE) {
            EGL14.eglDestroySurface(display, target);
        }
        EGL14.eglDestroyContext(display, context);
        EGL14.eglReleaseThread();
    }
}
