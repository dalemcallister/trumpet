package app.trumpet;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/** Recognises a MIDI file, on its own or inside a zip. */
final class MidiFile {
    private static final int MAX_BYTES = 4 << 20;

    private MidiFile() {}

    /** The MIDI data in a download, or null if it holds none. */
    static byte[] find(InputStream download) throws IOException {
        byte[] data = read(download);
        if (startsWith(data, "MThd")) return data;
        if (!startsWith(data, "PK")) return null;
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(data))) {
            for (ZipEntry entry; (entry = zip.getNextEntry()) != null; ) {
                if (!entry.getName().toLowerCase().matches(".*\\.midi?")) continue;
                byte[] inside = read(zip);
                if (startsWith(inside, "MThd")) return inside;
            }
        }
        return null;
    }

    private static byte[] read(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        for (int n; (n = in.read(buffer)) > 0; ) {
            out.write(buffer, 0, n);
            if (out.size() > MAX_BYTES) throw new IOException("Too large to be a MIDI file");
        }
        return out.toByteArray();
    }

    private static boolean startsWith(byte[] data, String tag) {
        for (int i = 0; i < tag.length(); i++) {
            if (data.length <= i || data[i] != tag.charAt(i)) return false;
        }
        return true;
    }
}
