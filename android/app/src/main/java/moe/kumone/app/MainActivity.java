package moe.kumone.app;

import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.WindowManager;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;

public class MainActivity extends BridgeActivity {

    private MediaSession mediaSession;
    private AudioFocusRequest focusRequest;

    /**
     * Storage Access Framework picker, owned by the activity instead of the
     * plugin: Capacitor's {@code @ActivityCallback} route never delivered a
     * result on this TV box (the picker closed, the callback stayed silent).
     * Registering here uses the plain androidx contract, which does.
     */
    private final ActivityResultLauncher<android.net.Uri> treeLauncher = registerForActivityResult(
        new ActivityResultContracts.OpenDocumentTree(),
        uri -> {
            if (getBridge() == null) return;
            PluginHandle handle = getBridge().getPlugin("KumoneStorage");
            if (handle == null) return;
            KumoneStoragePlugin plugin = (KumoneStoragePlugin) handle.getInstance();
            if (plugin != null) plugin.onTreePicked(uri);
        }
    );

    /** Called by the storage plugin when the user taps “选择 U 盘”. */
    public void launchTreePicker() {
        treeLauncher.launch(null);
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // must run before super.onCreate so Capacitor picks the plugin up
        registerPlugin(KumoneStoragePlugin.class);
        super.onCreate(savedInstanceState);

        // draw behind the status / navigation bars — the web layer pads itself
        // with env(safe-area-inset-*) so the glass chrome reaches the edges
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        controller.setAppearanceLightStatusBars(false);
        controller.setAppearanceLightNavigationBars(false);

        // music keeps playing across next/prev and FM auto-advance, which the
        // default "gesture required" policy would block after the first track
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
        }

        // a TV box / head unit is always powered — never dim while the app is open
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        setupMediaSession();
    }

    @Override
    public void onDestroy() {
        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
            mediaSession = null;
        }
        if (focusRequest != null) {
            AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
            if (am != null) am.abandonAudioFocusRequest(focusRequest);
            focusRequest = null;
        }
        super.onDestroy();
    }

    /**
     * A WebView has no MediaSession of its own, so play/pause keys from a TV
     * remote or a steering wheel never reach the page. Own a session here, grab
     * audio focus (so the keys are routed to us) and forward every action to the
     * player store inside the WebView.
     */
    private void setupMediaSession() {
        mediaSession = new MediaSession(this, "Kumone");
        mediaSession.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                sendMedia("play");
            }

            @Override
            public void onPause() {
                sendMedia("pause");
            }

            @Override
            public void onSkipToNext() {
                sendMedia("next");
            }

            @Override
            public void onSkipToPrevious() {
                sendMedia("prev");
            }

            @Override
            public void onStop() {
                sendMedia("stop");
            }
        });
        mediaSession.setPlaybackState(new PlaybackState.Builder()
                .setActions(PlaybackState.ACTION_PLAY
                        | PlaybackState.ACTION_PAUSE
                        | PlaybackState.ACTION_PLAY_PAUSE
                        | PlaybackState.ACTION_SKIP_TO_NEXT
                        | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                        | PlaybackState.ACTION_STOP)
                .setState(PlaybackState.STATE_PAUSED, 0, 1f)
                .build());
        mediaSession.setActive(true);

        AudioManager am = (AudioManager) getSystemService(AUDIO_SERVICE);
        if (am != null) {
            focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                            .build())
                    .setOnAudioFocusChangeListener(change -> { })
                    .build();
            am.requestAudioFocus(focusRequest);
        }
    }

    private void sendMedia(String action) {
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().evaluateJavascript(
                    "window.__kumoneMedia && window.__kumoneMedia('" + action + "')", null);
        }
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        String action = null;
        switch (keyCode) {
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
            case KeyEvent.KEYCODE_HEADSETHOOK:
                action = "toggle";
                break;
            case KeyEvent.KEYCODE_MEDIA_PLAY:
                action = "play";
                break;
            case KeyEvent.KEYCODE_MEDIA_PAUSE:
                action = "pause";
                break;
            case KeyEvent.KEYCODE_MEDIA_NEXT:
                action = "next";
                break;
            case KeyEvent.KEYCODE_MEDIA_PREVIOUS:
                action = "prev";
                break;
            case KeyEvent.KEYCODE_MEDIA_STOP:
                action = "stop";
                break;
            default:
                break;
        }
        if (action != null) {
            sendMedia(action);
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }
}
