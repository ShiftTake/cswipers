import { Capacitor } from '@capacitor/core';
import { Purchases } from '@revenuecat/purchases-capacitor';
import { assertSupportedBillingOffer } from './bankrollAccess.mjs';

const publicKey = import.meta.env.VITE_BANKROLL_REVENUECAT_IOS_KEY;
const entitlement = import.meta.env.VITE_BANKROLL_PREMIUM_ENTITLEMENT || 'premium';
export const billingConfigured = Capacitor.getPlatform() === 'ios' && Boolean(publicKey);
let configuredUser;
let configured = false;

export function premiumFromCustomer(customerInfo) {
  return Boolean(customerInfo?.entitlements?.active?.[entitlement]?.isActive);
}

export async function billingForUser(userId) {
  if (!billingConfigured) return { premium: false, monthly: null };
  if (!configured) {
    await Purchases.configure({ apiKey: publicKey, appUserID: userId });
    configured = true;
  } else if (configuredUser !== userId) await Purchases.logIn({ appUserID: userId });
  configuredUser = userId;
  const { customerInfo } = await Purchases.getCustomerInfo();
  const offerings = await Purchases.getOfferings();
  return { premium: premiumFromCustomer(customerInfo), monthly: offerings.current?.monthly || null };
}

export async function purchasePremium(monthly) {
  if (!billingConfigured || !monthly) throw new Error('Subscriptions are not available yet. No payment has been taken.');
  assertSupportedBillingOffer(monthly);
  const { customerInfo } = await Purchases.purchasePackage({ aPackage: monthly });
  return premiumFromCustomer(customerInfo);
}

export async function restorePremium() {
  if (!billingConfigured) throw new Error('Restore purchases is available in the configured iOS app.');
  const { customerInfo } = await Purchases.restorePurchases();
  return premiumFromCustomer(customerInfo);
}