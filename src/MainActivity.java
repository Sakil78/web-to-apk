package com.example.packager;

import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.io.IOException;
import java.io.InputStream;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        EdgeToEdge.enable(this);
        if (bridge == null) return;

        bridge.setWebViewClient(new BridgeWebViewClient(bridge) {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (request.isForMainFrame() && "GET".equals(request.getMethod())
                        && "https".equals(url.getScheme()) && "localhost".equals(url.getAuthority())) {
                    WebResourceResponse page = exportedPage(url.getPath());
                    if (page != null) return page;
                }
                return super.shouldInterceptRequest(view, request);
            }
        });

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView web = bridge.getWebView();
                if (web.canGoBack()) {
                    web.goBack();
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                    setEnabled(true);
                }
            }
        });
    }

    // Try both Next.js export layouts before Capacitor falls back to the SPA entry.
    private WebResourceResponse exportedPage(String path) {
        if (path == null || path.equals("/") || !path.startsWith("/") || path.contains("\\")
                || path.contains("//") || path.indexOf(0) >= 0) return null;
        for (String segment : path.split("/")) {
            if (segment.equals("..") || segment.equals(".")) return null;
        }
        String route = path.endsWith("/") ? path.substring(0, path.length() - 1) : path;
        for (String suffix : new String[] { ".html", "/index.html" }) {
            try {
                InputStream file = getAssets().open("public" + route + suffix);
                return new WebResourceResponse("text/html", "utf-8",
                    bridge.getLocalServer().getJavaScriptInjectedStream(file));
            } catch (IOException missing) {
                // Try the other layout, then delegate to Capacitor.
            }
        }
        return null;
    }
}
