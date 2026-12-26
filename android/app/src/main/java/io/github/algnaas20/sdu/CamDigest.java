package io.github.algnaas20.sdu;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** How a recorder checks a password without it being sent (RFC 2617, MD5): the same for its pictures and its pages. */
final class CamDigest {
    private static final Pattern PART = Pattern.compile("(\\w+)=(?:\"([^\"]*)\"|([^,\\s]*))");
    final String realm;
    private final String nonce;
    private final String opaque;
    private final boolean qop;
    private int count;

    private CamDigest(String realm, String nonce, String opaque, boolean qop) {
        this.realm = realm;
        this.nonce = nonce;
        this.opaque = opaque;
        this.qop = qop;
    }

    /** From the words after "WWW-Authenticate:"; null when it wants the password in the open, which it never gets. */
    static CamDigest read(String header) {
        if (header == null || !header.trim().toLowerCase(Locale.ROOT).startsWith("digest")) {
            return null;
        }
        String realm = "";
        String nonce = "";
        String opaque = "";
        String qop = "";
        Matcher part = PART.matcher(header.trim().substring(6));
        while (part.find()) {
            String value = part.group(2) != null ? part.group(2) : part.group(3);
            switch (part.group(1).toLowerCase(Locale.ROOT)) {
                case "realm": realm = value; break;
                case "nonce": nonce = value; break;
                case "opaque": opaque = value; break;
                case "qop": qop = value; break;
                default: break;
            }
        }
        return nonce.isEmpty() ? null : new CamDigest(realm, nonce, opaque, qop.contains("auth"));
    }

    /** What to send back for one request. */
    synchronized String answer(String method, String uri, String user, String password) {
        String who = md5(user + ":" + realm + ":" + password);
        String what = md5(method + ":" + uri);
        StringBuilder says = new StringBuilder("Digest username=\"").append(user).append("\", realm=\"").append(realm)
                .append("\", nonce=\"").append(nonce).append("\", uri=\"").append(uri).append("\"");
        if (qop) {
            String times = String.format(Locale.ROOT, "%08x", ++count);
            String own = Long.toHexString(new SecureRandom().nextLong());
            says.append(", qop=auth, nc=").append(times).append(", cnonce=\"").append(own).append("\", response=\"")
                    .append(md5(who + ":" + nonce + ":" + times + ":" + own + ":auth:" + what)).append("\"");
        } else {
            says.append(", response=\"").append(md5(who + ":" + nonce + ":" + what)).append("\"");
        }
        if (!opaque.isEmpty()) {
            says.append(", opaque=\"").append(opaque).append("\"");
        }
        return says.toString();
    }

    private static String md5(String text) {
        try {
            StringBuilder hex = new StringBuilder();
            for (byte one : MessageDigest.getInstance("MD5").digest(text.getBytes(StandardCharsets.UTF_8))) {
                hex.append(String.format(Locale.ROOT, "%02x", one));
            }
            return hex.toString();
        } catch (NoSuchAlgorithmException never) {
            throw new IllegalStateException(never);
        }
    }
}
