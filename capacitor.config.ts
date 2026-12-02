import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.dreamystudio.dreamy',
  appName: 'Dreamy',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  ios: {
    contentInset: 'automatic',
    backgroundColor: '#050507',
    allowsLinkPreview: false,
  },
  android: {
    backgroundColor: '#050507',
  },
};

export default config;
