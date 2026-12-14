import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";

const origin = process.env.EXPO_PUBLIC_APP_ORIGIN?.replace(/\/$/, "");
const configured = origin && /^https:\/\/[\w.-]+(:\d+)?$/.test(origin);
export default function App() {
  const web = useRef<WebView<{}>>(null),
    [retry, reload] = useState(0),
    [failed, set] = useState(false),
    [back, canGoBack] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const event = BackHandler.addEventListener("hardwareBackPress", () => {
      if (back) {
        web.current?.goBack();
        return true;
      }
      return false;
    });
    return () => event.remove();
  }, [back]);
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
        {configured && !failed ? (
          <WebView<{}>
            key={retry}
            ref={web}
            source={{ uri: origin }}
            style={styles.container}
            startInLoadingState
            renderLoading={() => (
              <ActivityIndicator
                color="#174c3c"
                style={StyleSheet.absoluteFill}
              />
            )}
            onNavigationStateChange={(s) => canGoBack(s.canGoBack)}
            onShouldStartLoadWithRequest={({ url }) => {
              if (
                url === origin ||
                url.startsWith(origin + "/") ||
                url === "about:blank"
              )
                return true;
              if (/^(https:\/\/|tel:|mailto:)/.test(url))
                Linking.openURL(url).catch(() => set(true));
              return false;
            }}
            onError={() => set(true)}
            onContentProcessDidTerminate={() => web.current?.reload()}
            allowsBackForwardNavigationGestures
            geolocationEnabled
            thirdPartyCookiesEnabled={false}
            mixedContentMode="never"
            allowFileAccess={false}
            javaScriptCanOpenWindowsAutomatically={false}
          />
        ) : (
          <View style={styles.error}>
            <Text style={styles.title}>Zameen360</Text>
            <Text>
              {configured
                ? "Connection unavailable. Check your network and try again."
                : "Configure the HTTPS app origin before building."}
            </Text>
            {configured && (
              <Pressable
                onPress={() => {
                  set(false);
                  reload(retry + 1);
                }}
              >
                <Text style={styles.title}>Retry</Text>
              </Pressable>
            )}
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f7f5ef" },
  error: {
    padding: 30,
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 18,
  },
  title: { fontSize: 24, color: "#174c3c", fontWeight: "700" },
});
