package moe.kumone.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;

import androidx.documentfile.provider.DocumentFile;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Lets the web layer keep its data on a USB stick or SD card.
 *
 * Two flavours, in priority order:
 *
 * <ol>
 *   <li><b>saf</b> — the user picked a folder through the Storage Access
 *       Framework; the tree URI is persisted and every file goes through
 *       {@link DocumentFile}.</li>
 *   <li><b>files</b> — bound automatically on first launch: if a removable
 *       volume is mounted, its {@code Android/data/<pkg>/files} folder is used
 *       directly, which needs no permission dialog and is cleaned up when the
 *       app is uninstalled.</li>
 * </ol>
 *
 * Everything lives in a {@code KumoneData} subfolder as flat files, which keeps
 * the JS side trivial (path → name mapping only).
 */
@CapacitorPlugin(name = "KumoneStorage")
public class KumoneStoragePlugin extends Plugin {

    private static final String PREFS = "kumone_storage";
    private static final String KEY_URI = "tree_uri";
    private static final String KEY_FILES = "files_dir";
    private static final String KEY_AUTO = "auto_disabled";
    private static final String FOLDER = "KumoneData";

    /** Pending “choose a folder” call, resolved by {@link #onTreePicked(Uri)}. */
    private PluginCall pendingPick;

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private DocumentFile tree() {
        String saved = prefs().getString(KEY_URI, null);
        if (saved == null) return null;
        try {
            DocumentFile dir = DocumentFile.fromTreeUri(getContext(), Uri.parse(saved));
            if (dir == null || !dir.exists() || !dir.canRead()) return null;
            return dir;
        } catch (Exception err) {
            return null;
        }
    }

    /** The `KumoneData` folder inside the SAF tree, created on demand. */
    private DocumentFile folder(boolean create) {
        DocumentFile root = tree();
        if (root == null) return null;
        DocumentFile existing = root.findFile(FOLDER);
        if (existing != null) return existing;
        return create ? root.createDirectory(FOLDER) : null;
    }

    /** The `KumoneData` folder on the auto-bound removable volume. */
    private File filesFolder(boolean create) {
        String saved = prefs().getString(KEY_FILES, null);
        if (saved == null) return null;
        File dir = new File(saved);
        if (!dir.exists() && create) {
            if (!dir.mkdirs()) return null;
        }
        if (!dir.isDirectory() || !dir.canWrite()) return null;
        return dir;
    }

    private String nameOf(DocumentFile dir) {
        String name = dir.getName();
        return name == null ? FOLDER : name;
    }

    /**
     * Looks for a mounted removable volume and, if one is there, binds its
     * app-private folder. Called on every boot; a SAF pick always wins.
     */
    @PluginMethod
    public void detect(PluginCall call) {
        JSObject out = new JSObject();

        if (prefs().getString(KEY_URI, null) != null) {
            out.put("bound", "saf");
            out.put("available", true);
            call.resolve(out);
            return;
        }

        File existing = filesFolder(false);
        if (existing != null) {
            out.put("bound", "files");
            out.put("available", true);
            out.put("path", existing.getAbsolutePath());
            call.resolve(out);
            return;
        }

        // the user asked to go back to internal storage — do not re-bind silently
        if (prefs().getBoolean(KEY_AUTO, false)) {
            out.put("available", false);
            call.resolve(out);
            return;
        }

        File found = findRemovable();
        if (found == null) {
            out.put("available", false);
            call.resolve(out);
            return;
        }

        prefs().edit().putString(KEY_FILES, found.getAbsolutePath()).apply();
        out.put("bound", "files");
        out.put("available", true);
        out.put("path", found.getAbsolutePath());
        call.resolve(out);
    }

    /** First writable app folder on a secondary volume (index 0 is internal). */
    private File findRemovable() {
        File[] dirs;
        try {
            dirs = getContext().getExternalFilesDirs(null);
        } catch (Exception err) {
            return null;
        }
        if (dirs == null) return null;
        for (int i = 1; i < dirs.length; i += 1) {
            File base = dirs[i];
            if (base == null) continue;
            if (!base.exists() && !base.mkdirs()) continue;
            if (!base.canWrite()) continue;
            File target = new File(base, FOLDER);
            if (!target.exists() && !target.mkdirs()) continue;
            if (!target.canWrite()) continue;
            return target;
        }
        return null;
    }

    @PluginMethod
    public void info(PluginCall call) {
        JSObject out = new JSObject();

        DocumentFile dir = folder(false);
        if (dir != null && dir.canRead() && dir.canWrite()) {
            out.put("active", true);
            out.put("mode", "saf");
            out.put("uri", dir.getUri().toString());
            out.put("name", nameOf(dir));
            call.resolve(out);
            return;
        }

        File files = filesFolder(false);
        if (files != null) {
            out.put("active", true);
            out.put("mode", "files");
            out.put("path", files.getAbsolutePath());
            out.put("name", files.getName());
            call.resolve(out);
            return;
        }

        out.put("active", false);
        call.resolve(out);
    }

    @PluginMethod
    public void pick(PluginCall call) {
        if (!(getActivity() instanceof MainActivity)) {
            call.reject("当前界面不支持选择文件夹");
            return;
        }
        pendingPick = call;
        ((MainActivity) getActivity()).launchTreePicker();
    }

    /**
     * Result of {@link MainActivity#launchTreePicker()}. Runs on the UI thread,
     * {@code uri} is null when the user backed out of the picker.
     */
    public void onTreePicked(Uri uri) {
        PluginCall call = pendingPick;
        pendingPick = null;

        if (uri == null) {
            if (call != null) {
                JSObject out = new JSObject();
                out.put("ok", false);
                out.put("canceled", true);
                call.resolve(out);
            }
            return;
        }
        try {
            getContext()
                .getContentResolver()
                .takePersistableUriPermission(
                    uri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                );
        } catch (SecurityException ignored) {
            // Some document providers hand out a non-persistable grant; the folder
            // still works for this session, it just has to be re-picked after a reboot.
        }
        // an explicit SAF choice replaces an auto-bound volume
        prefs().edit().putString(KEY_URI, uri.toString()).remove(KEY_FILES).remove(KEY_AUTO).apply();

        DocumentFile dir = folder(true);
        JSObject out = new JSObject();
        if (dir == null) {
            out.put("ok", false);
            out.put("error", "无法在该位置创建 KumoneData 目录");
        } else {
            out.put("ok", true);
            out.put("uri", dir.getUri().toString());
            out.put("name", nameOf(dir));
        }
        if (call != null) call.resolve(out);
    }

    @PluginMethod
    public void list(PluginCall call) {
        JSObject out = new JSObject();
        JSArray names = new JSArray();

        File direct = filesFolder(false);
        if (direct != null) {
            File[] children = direct.listFiles();
            if (children != null) {
                for (File child : children) {
                    if (child.isFile()) names.put(child.getName());
                }
            }
        } else {
            DocumentFile dir = folder(false);
            if (dir != null) {
                for (DocumentFile child : dir.listFiles()) {
                    if (child.isFile()) names.put(child.getName());
                }
            }
        }

        out.put("files", names);
        call.resolve(out);
    }

    @PluginMethod
    public void read(PluginCall call) {
        String name = call.getString("name");
        if (name == null) {
            call.reject("缺少文件名");
            return;
        }

        File direct = filesFolder(false);
        if (direct != null) {
            File file = new File(direct, name);
            if (!file.isFile()) {
                call.reject("文件不存在");
                return;
            }
            try (InputStream in = new FileInputStream(file)) {
                JSObject out = new JSObject();
                out.put("data", slurp(in));
                call.resolve(out);
            } catch (Exception err) {
                call.reject(err.getMessage() == null ? "读取失败" : err.getMessage());
            }
            return;
        }

        DocumentFile dir = folder(false);
        DocumentFile file = dir == null ? null : dir.findFile(name);
        if (file == null || !file.isFile()) {
            call.reject("文件不存在");
            return;
        }
        try (InputStream in = getContext().getContentResolver().openInputStream(file.getUri())) {
            if (in == null) {
                call.reject("无法读取文件");
                return;
            }
            JSObject out = new JSObject();
            out.put("data", slurp(in));
            call.resolve(out);
        } catch (Exception err) {
            call.reject(err.getMessage() == null ? "读取失败" : err.getMessage());
        }
    }

    private String slurp(InputStream in) throws Exception {
        byte[] buffer = new byte[8192];
        StringBuilder text = new StringBuilder();
        int read;
        while ((read = in.read(buffer)) != -1) {
            text.append(new String(buffer, 0, read, StandardCharsets.UTF_8));
        }
        return text.toString();
    }

    @PluginMethod
    public void write(PluginCall call) {
        String name = call.getString("name");
        String data = call.getString("data");
        if (name == null) {
            call.reject("缺少文件名");
            return;
        }
        String body = data == null ? "" : data;

        File direct = filesFolder(false);
        if (direct != null) {
            File file = new File(direct, name);
            try (OutputStream out = new FileOutputStream(file, false)) {
                out.write(body.getBytes(StandardCharsets.UTF_8));
                out.flush();
                JSObject result = new JSObject();
                result.put("ok", true);
                call.resolve(result);
            } catch (Exception err) {
                call.reject(err.getMessage() == null ? "写入失败" : err.getMessage());
            }
            return;
        }

        DocumentFile dir = folder(true);
        if (dir == null) {
            call.reject("外置存储不可用");
            return;
        }
        DocumentFile file = dir.findFile(name);
        if (file == null) file = dir.createFile("application/octet-stream", name);
        if (file == null) {
            call.reject("无法创建文件 " + name);
            return;
        }
        try (
            OutputStream out = getContext().getContentResolver().openOutputStream(file.getUri(), "wt")
        ) {
            if (out == null) {
                call.reject("无法写入文件 " + name);
                return;
            }
            out.write(body.getBytes(StandardCharsets.UTF_8));
            out.flush();
            JSObject result = new JSObject();
            result.put("ok", true);
            call.resolve(result);
        } catch (Exception err) {
            call.reject(err.getMessage() == null ? "写入失败" : err.getMessage());
        }
    }

    @PluginMethod
    public void remove(PluginCall call) {
        String name = call.getString("name");
        JSObject out = new JSObject();

        File direct = filesFolder(false);
        if (direct != null) {
            out.put("ok", name != null && new File(direct, name).delete());
            call.resolve(out);
            return;
        }

        DocumentFile dir = folder(false);
        DocumentFile file = name == null || dir == null ? null : dir.findFile(name);
        out.put("ok", file != null && file.delete());
        call.resolve(out);
    }

    @PluginMethod
    public void reset(PluginCall call) {
        prefs().edit().remove(KEY_URI).remove(KEY_FILES).putBoolean(KEY_AUTO, true).apply();
        JSObject out = new JSObject();
        out.put("ok", true);
        call.resolve(out);
    }

    @PluginMethod
    public void open(PluginCall call) {
        JSObject out = new JSObject();

        DocumentFile dir = folder(false);
        if (dir == null) {
            out.put("ok", false);
            out.put("error", "该位置位于 Android/data 下，请用文件管理器查看");
            call.resolve(out);
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(dir.getUri(), "vnd.android.document/directory");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            out.put("ok", true);
        } catch (Exception err) {
            out.put("ok", false);
        }
        call.resolve(out);
    }
}
