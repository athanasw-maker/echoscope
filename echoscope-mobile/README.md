# Echoscope Mobile (Android — React Native / Expo)

Mobile app ya **Echoscope** kwa ajili ya simu za **Android** iliyojengwa kwa **React Native (Expo SDK 52)**.

## Vipengele Vikuu
- **Njia Mbili za Kuhifadhi Data**:
  - **On-Device Android (Offline)**: Hufanya kazi moja kwa moja ndani ya simu yako (SecureStore + AsyncStorage) bila kuhitaji seva ya nje.
  - **Server Sync (Online)**: Huunganishwa na seva yako ya Echoscope (`server.ts`) kupitia URL unayoweza kuihariri.
- **Vuta Contacts Moja kwa Moja kutoka Simu ya Android**: Hutumia `expo-contacts` (`READ_CONTACTS`) kuingiza majina na namba za simu zako, au kuchagua faili la `.csv` / `.vcf` (`expo-document-picker`).
- **Uchambuzi wa Mawasiliano**: Hukokotoa asilimia za SMS/simu na kutenga namba zisizo active (siku 7, 14, 21, au 30).
- **Personal Cache yenye PIN (tarakimu 4–8)**: Hifadhi namba zisizo active nyuma ya PIN (ikiwa na uwezo wa kuweka PIN, kufunga, na kubadili PIN kwa kutumia `currentPin`).
- **Hamisha `active-contacts.vcf`**: Hutoa faili la `.vcf` kupitia Android Share Sheet (`expo-sharing`) ili ulipakie tena kwenye Contacts za simu.
- **Database Recovery**: Kutuma ombi lenye muda wa kusubiri na kutafuta kwa kumbukumbu (angalau herufi 3, majibu yasiyozidi 5).
- **Lugha Mbili**: Kiswahili (`SW`) na Kiingereza (`EN`) + menyu ya mistari mitatu (`☰`) juu kushoto.

## Jinsi ya Kuwasha Kwenye Simu Yako ya Android

### 1. Jaribu Haraka Kwa Expo Go
```bash
cd echoscope-mobile
npm install
npx expo start
```
Scan QR code kwa app ya **Expo Go** kwenye simu yako ya Android (hakikisha kompyuta na simu vipo kwenye Wi-Fi moja).

### 2. Tengeneza Faili la APK la Android
Kwa kutumia EAS Build (bure kwenye Expo account):
```bash
npm install -g eas-cli
cd echoscope-mobile
eas build -p android --profile preview
```
Au kama una Android Studio / Android SDK kwenye kompyuta:
```bash
cd echoscope-mobile
npx expo run:android
```

## Majaribio (Unit Tests)
```bash
cd echoscope-mobile
npm test
```
