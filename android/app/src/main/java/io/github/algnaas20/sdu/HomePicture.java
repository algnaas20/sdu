package io.github.algnaas20.sdu;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Home as it is on the screen, for SDU's menu, which lives in a process of its own (KeyService). Not exported: no other
 * app can ask, and nothing of it is kept.
 */
public final class HomePicture extends ContentProvider {
    private static final String PICTURE = "picture";
    private static final int WAIT_MS = 350;

    /** Not on the main thread. Null when Home is not in front or takes too long. */
    static Bitmap of(Context context) {
        try {
            Bundle answer = context.getContentResolver().call(Uri.parse("content://" + context.getPackageName() + ".home"),
                    PICTURE, null, null);
            return answer == null ? null : answer.getParcelable(PICTURE);
        } catch (RuntimeException refused) {
            return null;
        }
    }

    @Override
    public Bundle call(String method, String argument, Bundle extras) {
        CountDownLatch there = new CountDownLatch(1);
        AtomicReference<Bitmap> picture = new AtomicReference<>();
        new Handler(Looper.getMainLooper()).post(() -> MainActivity.picture(taken -> {
            picture.set(taken);
            there.countDown();
        }));
        Bundle answer = new Bundle();
        try {
            if (there.await(WAIT_MS, TimeUnit.MILLISECONDS)) {
                answer.putParcelable(PICTURE, picture.get());
            }
        } catch (InterruptedException stopped) {
            Thread.currentThread().interrupt();
        }
        return answer;
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public Cursor query(Uri uri, String[] what, String which, String[] with, String order) {
        return null;
    }

    @Override
    public String getType(Uri uri) {
        return null;
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        return null;
    }

    @Override
    public int delete(Uri uri, String which, String[] with) {
        return 0;
    }

    @Override
    public int update(Uri uri, ContentValues values, String which, String[] with) {
        return 0;
    }
}
