# DentaCarve release shrinking (R8, minifyEnabled + shrinkResources).
# React Native, Hermes, Expo modules, Firebase, react-native-svg/webview and
# MMKV ship their own consumer rules inside their AARs; the rules below only
# cover what those miss or what we reach via reflection / JNI / JS bridges.
# Verify after dependency upgrades: ./gradlew assembleRelease, install, smoke
# test login → cases → 3D preview → payment WebView.

# --- React Native core / new architecture (TurboModules + Fabric via JNI) ---
-keep class com.facebook.react.turbomodule.** { *; }
-keep class com.facebook.react.fabric.** { *; }
-keep class com.facebook.jni.** { *; }
-keep class com.facebook.hermes.unicode.** { *; }
-keep,allowobfuscation @interface com.facebook.proguard.annotations.DoNotStrip
-keep,allowobfuscation @interface com.facebook.common.internal.DoNotStrip
-keep @com.facebook.proguard.annotations.DoNotStrip class *
-keep @com.facebook.common.internal.DoNotStrip class *
-keepclassmembers class * {
    @com.facebook.proguard.annotations.DoNotStrip *;
    @com.facebook.common.internal.DoNotStrip *;
}
-keepclassmembers class * { native <methods>; }

# --- Expo modules: module definitions are looked up by class name ---
-keep class * extends expo.modules.kotlin.modules.Module { *; }
-keep class expo.modules.ExpoModulesPackageList { *; }
-keepclassmembers class * implements expo.modules.kotlin.records.Record { *; }

# --- WebViews: 3D viewer + Razorpay checkout post messages through a JS interface ---
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.reactnativecommunity.webview.** { *; }

# --- MMKV (JNI) / react-native-svg (view managers by name) ---
-keep class com.tencent.mmkv.** { *; }
-keep class com.mrousavy.mmkv.** { *; }
-keep class com.horcrux.svg.** { *; }

# --- Kotlin metadata / coroutines noise ---
-dontwarn kotlinx.coroutines.**
-dontwarn org.jetbrains.annotations.**
-dontwarn javax.annotation.**

# Keep line numbers for readable crash stacks (mapping.txt is uploaded with the AAB).
-keepattributes SourceFile,LineNumberTable,*Annotation*,Signature,InnerClasses,EnclosingMethod
-renamesourcefileattribute SourceFile
