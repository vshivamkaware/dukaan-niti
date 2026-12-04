import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Stack } from 'expo-router';
import { createIdempotencyKey, formatUserFriendlyError } from '@dukaan-niti/api-client';
import { formatInr, rupeesToPaise, type Product, type SupplierBill } from '@dukaan-niti/domain';
import { colors, radii, spacing, touchTargets, typography } from '@dukaan-niti/ui-tokens';
import { useMerchantSession } from '../src/context/MerchantSessionContext';
import { getMobileFirebase } from '../src/lib/firebase';

export default function MobileBillScannerScreen() {
  const { context, refreshContext } = useMerchantSession();
  const business = context?.activeBusiness;

  const [products, setProducts] = useState<Product[]>([]);
  const [billText, setBillText] = useState(
    'Supplier: Pune Agro Traders\nBill: INV-101\nIndrayani Rice, 10 kg, 66.00',
  );
  const [billPhotoUri, setBillPhotoUri] = useState<string | null>(null);
  const [scanned, setScanned] = useState<SupplierBill | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadProducts = useCallback(async () => {
    if (!business) return;
    try {
      const { api } = getMobileFirebase();
      const res = await api.listProducts({
        businessId: business.id,
        lowStockOnly: false,
        limit: 50,
      });
      setProducts(res.items);
    } catch (err) {
      setError(formatUserFriendlyError(err));
    }
  }, [business]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      await Promise.resolve();
      if (!cancelled) await loadProducts();
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [loadProducts]);

  if (!business) return null;

  async function handlePickBillPhoto(fromCamera: boolean) {
    setError(null);
    if (fromCamera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        setError('Camera access is needed to snap a supplier bill.');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.75,
      });
      if (!res.canceled && res.assets[0]) {
        setBillPhotoUri(res.assets[0].uri);
      }
    } else {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setError('Photo library access is needed to pick a bill image.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.75,
      });
      if (!res.canceled && res.assets[0]) {
        setBillPhotoUri(res.assets[0].uri);
      }
    }
  }

  async function handleScan() {
    if (!business) return;
    setError(null);
    setFeedback(null);
    try {
      const { api } = getMobileFirebase();
      const bill = await api.scanSupplierBill({
        businessId: business.id,
        rawBillText: billText.trim(),
        mimeType: billPhotoUri ? 'image/jpeg' : 'text/plain',
      });
      setScanned(bill);
    } catch (err) {
      setError(formatUserFriendlyError(err));
    }
  }

  async function handleConfirm() {
    if (!business || !scanned || scanned.items.length === 0) return;
    setError(null);
    try {
      const { api } = getMobileFirebase();
      await api.confirmSupplierBill({
        businessId: business.id,
        billId: scanned.id,
        supplierName: scanned.supplierName,
        billNumber: scanned.billNumber,
        items: scanned.items.map((item) => ({
          rawItemName: item.rawItemName,
          matchedProductId: item.matchedProductId ?? products[0]?.id ?? '',
          quantity: item.quantity,
          unit: item.unit,
          unitCostMinor: rupeesToPaise(item.unitCostMinor / 100),
        })),
        taxMinor: scanned.taxMinor,
        paidMinor: 0,
        idempotencyKey: createIdempotencyKey('mob_bill_conf'),
      });
      setScanned(null);
      setBillPhotoUri(null);
      setFeedback('Supplier bill confirmed and stock updated.');
      await refreshContext(business.id);
    } catch (err) {
      setError(formatUserFriendlyError(err));
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <Stack.Screen options={{ headerShown: true, title: 'Bill Scanner & Margin Guard' }} />
      <ScrollView contentContainerStyle={styles.container}>
        {feedback && <Text style={styles.successText}>{feedback}</Text>}
        {error && <Text style={styles.errorText}>{error}</Text>}

        <View style={styles.photoRow}>
          <Pressable onPress={() => void handlePickBillPhoto(true)} style={styles.photoBtn}>
            <Text style={styles.photoBtnText}>Take Bill Photo</Text>
          </Pressable>
          <Pressable onPress={() => void handlePickBillPhoto(false)} style={styles.photoBtn}>
            <Text style={styles.photoBtnText}>Pick from Gallery</Text>
          </Pressable>
        </View>

        {billPhotoUri && (
          <Image source={{ uri: billPhotoUri }} style={styles.previewImg} resizeMode="contain" />
        )}

        <TextInput
          multiline
          numberOfLines={4}
          value={billText}
          onChangeText={setBillText}
          style={styles.textarea}
        />

        <Pressable onPress={() => void handleScan()} style={styles.primaryButton}>
          <Text style={styles.primaryText}>Scan & Run Margin Guard</Text>
        </Pressable>

        {scanned && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{scanned.supplierName}</Text>
            <Text style={styles.metaText}>
              Confidence: {Math.round(scanned.overallConfidence * 100)}% ({scanned.extractionStatus}
              )
            </Text>
            {scanned.items.map((item, i) => (
              <View key={i} style={styles.lineCard}>
                <Text style={styles.cardTitle}>
                  {item.rawItemName}: {item.quantity} {item.unit} @ {formatInr(item.unitCostMinor)}
                </Text>
                {item.marginEvaluation?.alerts.length ? (
                  <Text style={styles.errorText}>
                    Alerts: {item.marginEvaluation.alerts.join(', ')}
                  </Text>
                ) : null}
              </View>
            ))}
            <Pressable onPress={() => void handleConfirm()} style={styles.confirmButton}>
              <Text style={styles.primaryText}>Confirm Purchase & Update Stock</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.surfaceSubtle },
  container: { padding: spacing.md, gap: spacing.sm },
  photoRow: { flexDirection: 'row', gap: spacing.xs },
  photoBtn: {
    flex: 1,
    minHeight: touchTargets.minimumDp,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.brandPrimary,
    backgroundColor: colors.brandSoft,
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoBtnText: { color: colors.brandPrimary, fontWeight: '700', fontSize: typography.captionSize },
  previewImg: {
    width: '100%',
    height: 160,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  textarea: {
    minHeight: 110,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.sm,
    backgroundColor: colors.surface,
    textAlignVertical: 'top',
  },
  primaryButton: {
    minHeight: touchTargets.minimumDp,
    borderRadius: radii.md,
    backgroundColor: colors.brandPrimary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmButton: {
    minHeight: touchTargets.minimumDp,
    borderRadius: radii.md,
    backgroundColor: colors.success,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryText: { color: colors.textOnBrand, fontWeight: '700' },
  errorText: { color: colors.danger, fontSize: typography.captionSize },
  successText: { color: colors.success, fontWeight: '700' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  lineCard: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  cardTitle: { color: colors.textPrimary, fontWeight: '700', fontSize: typography.bodySize },
  metaText: { color: colors.textSecondary, fontSize: typography.captionSize },
});
