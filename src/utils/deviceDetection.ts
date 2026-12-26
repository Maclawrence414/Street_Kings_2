export type DeviceType = 'desktop' | 'laptop' | 'tablet' | 'android' | 'iphone';
export type ActiveInputMode = 'keyboard' | 'touch' | 'gamepad';

export interface DeviceInfo {
  deviceType: DeviceType;
  isMobile: boolean;
  isTablet: boolean;
  isTouchPrimary: boolean;
  hasCoarsePointer: boolean;
  hasHover: boolean;
  userAgent: string;
}

interface NavigatorUADataLike {
  mobile?: boolean;
  platform?: string;
}

export function detectDeviceFromSignals(signals: {
  userAgent: string;
  platform?: string;
  maxTouchPoints?: number;
  hasCoarsePointer: boolean;
  hasFinePointer: boolean;
  hasHover: boolean;
  anyCoarsePointer?: boolean;
  uaDataMobile?: boolean;
  viewportMin?: number;
  viewportMax?: number;
}): DeviceInfo {
  const ua = (signals.userAgent || '').toLowerCase();
  const platform = (signals.platform || '').toLowerCase();
  const touchPts = signals.maxTouchPoints ?? 0;
  const minDim = signals.viewportMin ?? 1024;
  const maxDim = signals.viewportMax ?? 1440;

  // Explicit mobile phone detection via UA / UA-CH
  const isIPhoneOrIPod = /iphone|ipod/.test(ua);
  const isAndroidPhone = /android/.test(ua) && /mobile/.test(ua);
  const isOtherPhone = /windows phone|blackberry|bb10|opera mini|iemobile/.test(ua);

  // Explicit tablet detection (including iPadOS 13+ reporting MacIntel with touch points)
  const isIPad = /ipad/.test(ua) || (platform === 'macintel' && touchPts > 1);
  const isAndroidTablet = /android/.test(ua) && !/mobile/.test(ua);
  const isTabletUA = isIPad || isAndroidTablet || /tablet|kindle|silk|playbook/.test(ua);

  // Touch laptops / Chromebooks report maxTouchPoints > 0, BUT have fine pointer + hover + desktop UA!
  const hasDesktopPointer = signals.hasFinePointer && signals.hasHover;

  // Treat as touch-primary ONLY when the primary input is coarse/no-hover OR explicit phone/tablet UA
  const isTouchPrimary =
    isIPhoneOrIPod ||
    isAndroidPhone ||
    isOtherPhone ||
    isTabletUA ||
    (signals.hasCoarsePointer && !signals.hasHover && !hasDesktopPointer) ||
    Boolean(signals.uaDataMobile && !hasDesktopPointer);

  if (isIPhoneOrIPod) {
    return {
      deviceType: 'iphone',
      isMobile: true,
      isTablet: false,
      isTouchPrimary: true,
      hasCoarsePointer: signals.hasCoarsePointer,
      hasHover: signals.hasHover,
      userAgent: signals.userAgent,
    };
  }

  if (isAndroidPhone || isOtherPhone) {
    return {
      deviceType: 'android',
      isMobile: true,
      isTablet: false,
      isTouchPrimary: true,
      hasCoarsePointer: signals.hasCoarsePointer,
      hasHover: signals.hasHover,
      userAgent: signals.userAgent,
    };
  }

  if (isTabletUA) {
    return {
      deviceType: 'tablet',
      isMobile: false,
      isTablet: true,
      isTouchPrimary: true,
      hasCoarsePointer: signals.hasCoarsePointer,
      hasHover: signals.hasHover,
      userAgent: signals.userAgent,
    };
  }

  // Fallback for unknown touch-only devices with no fine hover pointer
  if (isTouchPrimary) {
    const looksLikePhone = minDim < 600 && maxDim <= 1024;
    const isAndroidLike = /android/.test(ua);
    return {
      deviceType: looksLikePhone ? (isAndroidLike ? 'android' : 'iphone') : 'tablet',
      isMobile: looksLikePhone,
      isTablet: !looksLikePhone,
      isTouchPrimary: true,
      hasCoarsePointer: signals.hasCoarsePointer,
      hasHover: signals.hasHover,
      userAgent: signals.userAgent,
    };
  }

  // Laptop vs Desktop heuristic (for informational label; both use PC keyboard controls)
  const isLaptop =
    /laptop|chromebook|macbook/.test(ua) ||
    (touchPts > 0 && hasDesktopPointer) ||
    (maxDim <= 1600 && minDim <= 1050 && /windows nt|macintosh|linux/.test(ua));

  return {
    deviceType: isLaptop ? 'laptop' : 'desktop',
    isMobile: false,
    isTablet: false,
    isTouchPrimary: false,
    hasCoarsePointer: signals.hasCoarsePointer,
    hasHover: signals.hasHover,
    userAgent: signals.userAgent,
  };
}

export function detectDevice(): DeviceInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      deviceType: 'desktop',
      isMobile: false,
      isTablet: false,
      isTouchPrimary: false,
      hasCoarsePointer: false,
      hasHover: true,
      userAgent: '',
    };
  }

  const nav = navigator as Navigator & { userAgentData?: NavigatorUADataLike };
  const mq = (q: string) => {
    try {
      return window.matchMedia(q).matches;
    } catch {
      return false;
    }
  };

  return detectDeviceFromSignals({
    userAgent: navigator.userAgent || '',
    platform: navigator.platform || nav.userAgentData?.platform || '',
    maxTouchPoints: navigator.maxTouchPoints || 0,
    hasCoarsePointer: mq('(pointer: coarse)'),
    hasFinePointer: mq('(pointer: fine)'),
    hasHover: mq('(hover: hover)'),
    anyCoarsePointer: mq('(any-pointer: coarse)'),
    uaDataMobile: nav.userAgentData?.mobile,
    viewportMin: Math.min(window.innerWidth, window.innerHeight),
    viewportMax: Math.max(window.innerWidth, window.innerHeight),
  });
}

export function shouldUseTouchControls(
  preference: 'auto' | 'always' | 'off',
  device: DeviceInfo,
  overrideMode?: ActiveInputMode | null
): boolean {
  if (preference === 'always') return true;
  if (preference === 'off') return false;
  if (overrideMode === 'touch') return true;
  if (overrideMode === 'keyboard' || overrideMode === 'gamepad') return false;
  return device.isTouchPrimary;
}

export function getDeviceLabel(device: DeviceInfo): string {
  switch (device.deviceType) {
    case 'iphone':
      return 'iPhone (Touch)';
    case 'android':
      return 'Android (Touch)';
    case 'tablet':
      return 'Tablet (Touch)';
    case 'laptop':
      return 'Laptop (Keyboard)';
    default:
      return 'Desktop PC (Keyboard)';
  }
}
