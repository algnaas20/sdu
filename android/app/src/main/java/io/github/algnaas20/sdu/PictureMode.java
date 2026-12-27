package io.github.algnaas20.sdu;

import android.annotation.SuppressLint;
import android.os.IBinder;
import android.os.Parcel;
import android.os.RemoteException;

import java.util.Arrays;

/**
 * The picture mode of a TCL, read and changed with one press. Android has no such thing for apps; TCL's own service has,
 * and answers any app. A TV without it keeps the arrow to its own page.
 */
final class PictureMode {
    /** The mode of the TV's service, and what it is called. */
    static final class Mode {
        final int number;
        final String ar;
        final String en;

        Mode(int number, String ar, String en) {
            this.number = number;
            this.ar = ar;
            this.en = en;
        }
    }

    private static final String SERVICE = "tcl_tv_display";
    private static final String TOKEN = "com.tcl.tv.display.ITvDisplayManagerService";
    private static final int GET = 27;
    private static final int SET = 26;
    /** Applied and kept, as from the TV's own page. */
    private static final int BOTH = 2;
    /** An ordinary picture. HDR and Dolby have numbers of their own, which are left to the TV's own page. */
    private static final Mode[] ORDINARY = {
        new Mode(0, "قياسي", "Standard"), new Mode(1, "حيوي", "Vivid"), new Mode(2, "هادئ", "Mild"),
        new Mode(3, "أفلام", "Movie"), new Mode(4, "رياضة", "Sports"), new Mode(11, "Smart HDR", "Smart HDR"),
        new Mode(60, "صانع الأفلام", "Filmmaker"),
    };

    private final IBinder service;

    PictureMode() {
        service = find();
    }

    @SuppressLint({"PrivateApi", "DiscouragedPrivateApi"})
    private static IBinder find() {
        try {
            return (IBinder) Class.forName("android.os.ServiceManager").getMethod("getService", String.class).invoke(null, SERVICE);
        } catch (ReflectiveOperationException | RuntimeException none) {
            return null;
        }
    }

    Mode[] modes() {
        return ORDINARY;
    }

    /** Null when the TV has no such service, or shows a kind of picture that has modes of its own. */
    Mode now() {
        int number = ask(GET);
        return Arrays.stream(ORDINARY).filter(mode -> mode.number == number).findFirst().orElse(null);
    }

    void choose(Mode mode) {
        ask(SET, 0, mode.number, BOTH, BOTH);
    }

    private int ask(int call, int... values) {
        if (service == null) {
            return -1;
        }
        Parcel question = Parcel.obtain();
        Parcel answer = Parcel.obtain();
        try {
            question.writeInterfaceToken(TOKEN);
            for (int value : values) {
                question.writeInt(value);
            }
            if (!service.transact(call, question, answer, 0)) {
                return -1;
            }
            answer.readException();
            return answer.dataAvail() >= 4 ? answer.readInt() : -1;
        } catch (RemoteException | RuntimeException refused) {
            return -1;
        } finally {
            question.recycle();
            answer.recycle();
        }
    }
}
