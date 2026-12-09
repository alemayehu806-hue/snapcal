// Full-screen barcode scanner. Mounted only while open, so the camera turns off when it closes.
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { C, F, ICON } from './theme';
import { lookupBarcode } from './meal';

const TYPES = ['ean13', 'ean8', 'upc_a', 'upc_e']; // grocery barcodes

export default function Scanner({ onClose, onFound }) {
  const [perm, requestPerm] = useCameraPermissions();
  const [busy, setBusy] = useState(false);
  const locked = useRef(false); // the camera fires many times per second; handle one code at a time
  const unlock = () => { locked.current = false; };

  const scanned = async ({ data }) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    try {
      const item = await lookupBarcode(data);
      if (item) return onFound(item);
      Alert.alert('Not in the database yet', `Barcode ${data} isn’t in Open Food Facts. Build it from the label instead?`, [
        { text: 'Scan again', onPress: unlock },
        { text: 'Build it', onPress: () => onFound(null) },
      ]);
    } catch (e) {
      Alert.alert('Lookup failed', e.message, [{ text: 'OK', onPress: unlock }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={s.screen}>
        {perm?.granted ? (
          <CameraView style={StyleSheet.absoluteFill} barcodeScannerSettings={{ barcodeTypes: TYPES }} onBarcodeScanned={scanned} />
        ) : (
          <View style={s.center}>
            {!perm ? (
              <ActivityIndicator color={C.accent} />
            ) : (
              <>
                <Ionicons name="barcode" size={64} color={C.accent} />
                <Text style={s.title}>SCAN BARCODES</Text>
                <Text style={s.body}>SnapCal needs the camera to read food barcodes. Nothing is recorded or saved.</Text>
                <Pressable
                  onPress={perm.canAskAgain ? requestPerm : () => Linking.openSettings()}
                  style={({ pressed }) => [s.btn, pressed && { opacity: 0.7 }]}
                  accessibilityRole="button"
                >
                  <Text style={s.btnText}>{perm.canAskAgain ? 'ALLOW CAMERA' : 'OPEN SETTINGS'}</Text>
                </Pressable>
              </>
            )}
          </View>
        )}

        {perm?.granted && (
          <View style={s.overlay} pointerEvents="none">
            <View style={s.frame} />
            <View style={s.hintPill}>
              {busy && <ActivityIndicator color={C.onAccent} />}
              <Text style={s.hint}>{busy ? 'Looking it up…' : 'Point at the barcode'}</Text>
            </View>
          </View>
        )}

        <Pressable onPress={onClose} style={s.close} accessibilityRole="button" accessibilityLabel="Close scanner">
          <Ionicons name="close" size={ICON.lg} color={C.text} />
        </Pressable>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.canvas },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 },
  title: { fontSize: 30, fontFamily: F.display, color: C.text, letterSpacing: 1 },
  body: { fontSize: 15, fontFamily: F.semibold, color: C.muted, textAlign: 'center', lineHeight: 22 },
  btn: { minHeight: 50, paddingHorizontal: 28, borderRadius: 25, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  btnText: { fontFamily: F.display, fontSize: 18, letterSpacing: 1, color: C.onAccent },
  overlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: 24 },
  frame: { width: 280, height: 160, borderRadius: 20, borderWidth: 3, borderColor: C.accent },
  hintPill: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 22, backgroundColor: C.accent },
  hint: { fontSize: 16, fontFamily: F.heavy, color: C.onAccent },
  close: { position: 'absolute', top: 56, right: 16, width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
});
