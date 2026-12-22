import {
  // Offers & discounts
  BadgePercent, BellRing, Crown, Flame, Gem, Gift, Megaphone, PartyPopper, Percent,
  Sparkles, Star, Tag, Tags, Ticket, TicketPercent, Zap,
  // Products & shopping
  Apple, Baby, Backpack, Box, Boxes, CakeSlice, Camera, Coffee, Dumbbell, Flower2,
  Footprints, Glasses, Handbag, Headphones, Image, Lamp, Laptop, Leaf, Luggage,
  Package, PackageCheck, PackageOpen, Palette, PawPrint, Recycle, Scissors, Shirt,
  ShoppingBag, ShoppingBasket, ShoppingCart, Smartphone, Sofa, SprayCan, Store, Sun,
  ToyBrick, Utensils, Warehouse, Watch, Bike,
  // Shipping & delivery
  ArrowLeftRight, CalendarCheck, CalendarDays, Clock, Compass, MapPin, MapPinned,
  Navigation, Plane, RefreshCcw, RotateCcw, Route, Ship, Timer, Truck, Undo2,
  // Payments & wallet
  Banknote, Coins, CreditCard, HandCoins, PiggyBank, QrCode, Receipt, ReceiptText,
  ScanLine, Wallet,
  // Trust & support
  Award, BadgeCheck, CircleCheck, CircleCheckBig, Handshake, Headset, HeartHandshake,
  KeyRound, LifeBuoy, Lock, Mail, Medal, MessageCircle, MessageSquare, PhoneCall,
  Send, Shield, ShieldCheck, Smile, SmilePlus, ThumbsUp, Trophy, UserCheck, UserPlus,
  Users,
  // Engagement & loyalty
  Bell, Globe, Heart, Languages, Lightbulb, Repeat, Rocket, Share2, Sunrise, Target,
  TrendingUp,
  // Legacy icons kept only so previously-saved templates keep rendering
  Building2, Cloud, FileText, Landmark, Layers,
  type LucideIcon,
} from 'lucide-react'

/**
 * Storefront mirror of the Vitrine editor icon catalog.
 * Keep these names in sync with:
 * dracodesk/frontend/src/admin/components/vitrineIcons.ts
 */
const VITRINE_ICONS: Readonly<Record<string, LucideIcon>> = {
  // offers
  BadgePercent, Percent, Tags, Tag, TicketPercent, Ticket, Gift, PartyPopper, Flame,
  Zap, Megaphone, BellRing, Crown, Gem, Star,
  // products
  ShoppingBag, ShoppingCart, ShoppingBasket, Store, Package, PackageCheck, PackageOpen,
  Boxes, Box, Warehouse, Shirt, Footprints, Watch, Smartphone, Laptop, Headphones,
  Camera, Glasses, SprayCan, Sofa, Lamp, Baby, ToyBrick, Dumbbell, Bike, Utensils,
  Coffee, Apple, CakeSlice, Scissors, Palette, Recycle, Leaf, Sun, Flower2, PawPrint,
  Backpack, Luggage, Handbag, Image,
  // shipping
  Truck, MapPin, MapPinned, Timer, Clock, CalendarDays, CalendarCheck, RotateCcw,
  RefreshCcw, ArrowLeftRight, Undo2, Plane, Ship, Route, Navigation, Compass,
  // payments
  Wallet, CreditCard, Banknote, Coins, HandCoins, PiggyBank, Receipt, ReceiptText,
  ScanLine, QrCode,
  // trust
  ShieldCheck, Shield, BadgeCheck, CircleCheck, CircleCheckBig, Lock, KeyRound, Headset,
  MessageCircle, MessageSquare, PhoneCall, Mail, Send, LifeBuoy, HeartHandshake,
  Handshake, Users, UserCheck, UserPlus, Smile, SmilePlus, ThumbsUp, Award, Medal,
  Trophy,
  // engagement
  Heart, Repeat, Target, TrendingUp, Rocket, Lightbulb, Bell, Sparkles, Share2,
  Sunrise, Globe, Languages,
}

/** Names from earlier releases. They remain resolvable but are no longer offered. */
const LEGACY_ICONS: Readonly<Record<string, LucideIcon>> = {
  Building2,
  Cloud,
  FileText,
  Landmark,
  Layers,
}

function normalizeIconKey(value: string): string {
  return String(value || '').replace(/[\s_-]+/g, '').toLowerCase()
}

const ICON_BY_NORMALIZED_KEY = new Map<string, LucideIcon>()

for (const [name, icon] of Object.entries(LEGACY_ICONS)) {
  ICON_BY_NORMALIZED_KEY.set(normalizeIconKey(name), icon)
}

for (const [name, icon] of Object.entries(VITRINE_ICONS)) {
  ICON_BY_NORMALIZED_KEY.set(normalizeIconKey(name), icon)
}

/**
 * Resolves both the current PascalCase names and the legacy lower-case /
 * camelCase names (tag, shieldCheck, shoppingBag...) to a Lucide component.
 */
export function getVitrineIcon(name: string | undefined | null): LucideIcon | undefined {
  const raw = String(name || '').trim()
  if (!raw) return undefined
  return ICON_BY_NORMALIZED_KEY.get(normalizeIconKey(raw))
}
