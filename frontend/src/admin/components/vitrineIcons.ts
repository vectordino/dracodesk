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

export type VitrineIconCategory = 'offers' | 'products' | 'shipping' | 'payments' | 'trust' | 'engagement'

export type VitrineIconOption = {
  /** Canonical name stored in the template customization. */
  name: string
  icon: LucideIcon
  category: VitrineIconCategory
  /** English label used by the picker and by search. */
  label: string
  /** Arabic label shown to Arabic admins and matched by Arabic search. */
  labelAr: string
  /** Extra search terms (English + Arabic) to make discovery easier. */
  keywords?: string[]
}

export const VITRINE_ICON_CATEGORIES: ReadonlyArray<{
  id: VitrineIconCategory
  labelKey: string
  label: string
  labelAr: string
}> = [
  { id: 'offers', labelKey: 'admin.vitrineIcons.category.offers', label: 'Offers & Discounts', labelAr: 'العروض والخصومات' },
  { id: 'products', labelKey: 'common.products', label: 'Products', labelAr: 'المنتجات' },
  { id: 'shipping', labelKey: 'admin.vitrineIcons.category.shipping', label: 'Shipping & Delivery', labelAr: 'الشحن والتوصيل' },
  { id: 'payments', labelKey: 'admin.vitrineIcons.category.payments', label: 'Payments', labelAr: 'الدفع والمحفظة' },
  { id: 'trust', labelKey: 'admin.vitrineIcons.category.trust', label: 'Trust & Support', labelAr: 'الثقة والدعم' },
  { id: 'engagement', labelKey: 'admin.vitrineIcons.category.engagement', label: 'Loyalty & Engagement', labelAr: 'الولاء والتفاعل' },
]

/**
 * Merchant-first icon set for the Vitrine slides.
 * Names are stored in PascalCase to stay compatible with the storefront
 * icon map and with customizations saved by earlier versions.
 */
export const VITRINE_ICONS: ReadonlyArray<VitrineIconOption> = [
  // ---------------------------------------------------------------- offers
  { name: 'BadgePercent', icon: BadgePercent, category: 'offers', label: 'Discount', labelAr: 'خصم', keywords: ['sale', 'off', 'تخفيض', 'عرض'] },
  { name: 'Percent', icon: Percent, category: 'offers', label: 'Percentage', labelAr: 'نسبة مئوية', keywords: ['ratio', 'نسبة'] },
  { name: 'Tags', icon: Tags, category: 'offers', label: 'Price Tags', labelAr: 'بطاقات الأسعار', keywords: ['prices', 'labels', 'أسعار', 'ملصقات'] },
  { name: 'Tag', icon: Tag, category: 'offers', label: 'Price Tag', labelAr: 'بطاقة سعر', keywords: ['label', 'price', 'سعر', 'ملصق'] },
  { name: 'TicketPercent', icon: TicketPercent, category: 'offers', label: 'Coupon', labelAr: 'كوبون خصم', keywords: ['coupon', 'promo', 'كوبون', 'قسيمة'] },
  { name: 'Ticket', icon: Ticket, category: 'offers', label: 'Voucher', labelAr: 'قسيمة', keywords: ['voucher', 'ticket', 'تذكرة'] },
  { name: 'Gift', icon: Gift, category: 'offers', label: 'Gift', labelAr: 'هدية', keywords: ['present', 'free', 'مجاني'] },
  { name: 'PartyPopper', icon: PartyPopper, category: 'offers', label: 'Celebration', labelAr: 'عرض احتفالي', keywords: ['party', 'festival', 'مهرجان', 'احتفال'] },
  { name: 'Flame', icon: Flame, category: 'offers', label: 'Hot Deal', labelAr: 'عرض ساخن', keywords: ['hot', 'trending', 'حار', 'رائج'] },
  { name: 'Zap', icon: Zap, category: 'offers', label: 'Flash Sale', labelAr: 'عرض خاطف', keywords: ['fast', 'lightning', 'سريع', 'برق'] },
  { name: 'Megaphone', icon: Megaphone, category: 'offers', label: 'Announcement', labelAr: 'إعلان', keywords: ['announce', 'campaign', 'حملة', 'إعلانات'] },
  { name: 'BellRing', icon: BellRing, category: 'offers', label: 'Alert', labelAr: 'تنبيه', keywords: ['notification', 'reminder', 'تذكير', 'إشعار'] },
  { name: 'Crown', icon: Crown, category: 'offers', label: 'VIP', labelAr: 'كبار العملاء', keywords: ['royal', 'premium', 'ملكي', 'مميز'] },
  { name: 'Gem', icon: Gem, category: 'offers', label: 'Premium', labelAr: 'منتج فاخر', keywords: ['luxury', 'diamond', 'فاخر', 'ألماس'] },
  { name: 'Star', icon: Star, category: 'offers', label: 'Featured', labelAr: 'مميز', keywords: ['favorite', 'rating', 'تقييم', 'مفضلة'] },

  // -------------------------------------------------------------- products
  { name: 'ShoppingBag', icon: ShoppingBag, category: 'products', label: 'Shopping Bag', labelAr: 'حقيبة تسوق', keywords: ['shop', 'bag', 'شراء', 'تسوق'] },
  { name: 'ShoppingCart', icon: ShoppingCart, category: 'products', label: 'Shopping Cart', labelAr: 'سلة تسوق', keywords: ['cart', 'basket', 'سلة', 'مشتريات'] },
  { name: 'ShoppingBasket', icon: ShoppingBasket, category: 'products', label: 'Shopping Basket', labelAr: 'سلة مشتريات', keywords: ['basket', 'groceries', 'بقالة'] },
  { name: 'Store', icon: Store, category: 'products', label: 'Store', labelAr: 'متجر', keywords: ['shop', 'market', 'محل', 'سوق'] },
  { name: 'Package', icon: Package, category: 'products', label: 'Package', labelAr: 'طرد', keywords: ['parcel', 'box', 'شحنة', 'صندوق'] },
  { name: 'PackageCheck', icon: PackageCheck, category: 'products', label: 'Order Ready', labelAr: 'طلب جاهز', keywords: ['ready', 'packed', 'جاهز', 'مجهز'] },
  { name: 'PackageOpen', icon: PackageOpen, category: 'products', label: 'Unboxing', labelAr: 'فتح الطرد', keywords: ['open', 'unbox', 'فتح'] },
  { name: 'Boxes', icon: Boxes, category: 'products', label: 'Boxes', labelAr: 'صناديق', keywords: ['stock', 'inventory', 'مخزون'] },
  { name: 'Box', icon: Box, category: 'products', label: 'Box', labelAr: 'صندوق', keywords: ['package', 'carton', 'كرتون'] },
  { name: 'Warehouse', icon: Warehouse, category: 'products', label: 'Warehouse', labelAr: 'مستودع', keywords: ['storage', 'stock', 'تخزين', 'مخزن'] },
  { name: 'Shirt', icon: Shirt, category: 'products', label: 'Clothing', labelAr: 'ملابس', keywords: ['fashion', 'apparel', 'أزياء', 'قميص'] },
  { name: 'Footprints', icon: Footprints, category: 'products', label: 'Shoes', labelAr: 'أحذية', keywords: ['footwear', 'sneakers', 'حذاء'] },
  { name: 'Watch', icon: Watch, category: 'products', label: 'Watches', labelAr: 'ساعات', keywords: ['watch', 'accessories', 'ساعة', 'إكسسوارات'] },
  { name: 'Smartphone', icon: Smartphone, category: 'products', label: 'Mobiles', labelAr: 'جوالات', keywords: ['phone', 'mobile', 'إلكترونيات', 'جوال'] },
  { name: 'Laptop', icon: Laptop, category: 'products', label: 'Laptops', labelAr: 'لابتوب', keywords: ['computer', 'electronics', 'كمبيوتر', 'إلكترونيات'] },
  { name: 'Headphones', icon: Headphones, category: 'products', label: 'Audio', labelAr: 'صوتيات', keywords: ['sound', 'music', 'سماعات', 'موسيقى'] },
  { name: 'Camera', icon: Camera, category: 'products', label: 'Cameras', labelAr: 'كاميرات', keywords: ['photo', 'تصوير', 'كاميرا'] },
  { name: 'Glasses', icon: Glasses, category: 'products', label: 'Eyewear', labelAr: 'نظارات', keywords: ['sunglasses', 'eyes', 'عيون', 'نظارة'] },
  { name: 'SprayCan', icon: SprayCan, category: 'products', label: 'Perfumes', labelAr: 'عطور', keywords: ['fragrance', 'beauty', 'عطر', 'تجميل'] },
  { name: 'Sofa', icon: Sofa, category: 'products', label: 'Furniture', labelAr: 'أثاث', keywords: ['home', 'interior', 'منزل', 'كنب'] },
  { name: 'Lamp', icon: Lamp, category: 'products', label: 'Lighting', labelAr: 'إضاءة', keywords: ['light', 'home', 'مصباح', 'منزل'] },
  { name: 'Baby', icon: Baby, category: 'products', label: 'Baby & Kids', labelAr: 'الأطفال', keywords: ['kids', 'toys', 'أطفال', 'رضع'] },
  { name: 'ToyBrick', icon: ToyBrick, category: 'products', label: 'Toys', labelAr: 'ألعاب', keywords: ['kids', 'play', 'لعبة'] },
  { name: 'Dumbbell', icon: Dumbbell, category: 'products', label: 'Sports', labelAr: 'رياضة', keywords: ['fitness', 'gym', 'لياقة', 'رياضي'] },
  { name: 'Bike', icon: Bike, category: 'products', label: 'Bikes', labelAr: 'دراجات', keywords: ['cycling', 'outdoor', 'دراجة'] },
  { name: 'Utensils', icon: Utensils, category: 'products', label: 'Kitchen', labelAr: 'مطبخ', keywords: ['food', 'restaurant', 'طعام', 'مطعم'] },
  { name: 'Coffee', icon: Coffee, category: 'products', label: 'Coffee', labelAr: 'قهوة', keywords: ['cafe', 'drink', 'كافيه', 'مشروب'] },
  { name: 'Apple', icon: Apple, category: 'products', label: 'Groceries', labelAr: 'بقالة', keywords: ['fruit', 'fresh', 'فواكه', 'طازج'] },
  { name: 'CakeSlice', icon: CakeSlice, category: 'products', label: 'Sweets', labelAr: 'حلويات', keywords: ['cake', 'bakery', 'كيك', 'مخبوزات'] },
  { name: 'Scissors', icon: Scissors, category: 'products', label: 'Tailoring', labelAr: 'خياطة', keywords: ['cut', 'salon', 'قص', 'صالون'] },
  { name: 'Palette', icon: Palette, category: 'products', label: 'Beauty', labelAr: 'تجميل', keywords: ['makeup', 'art', 'مكياج', 'فن'] },
  { name: 'Recycle', icon: Recycle, category: 'products', label: 'Eco Friendly', labelAr: 'صديق للبيئة', keywords: ['green', 'sustainable', 'بيئة', 'إعادة تدوير'] },
  { name: 'Leaf', icon: Leaf, category: 'products', label: 'Natural', labelAr: 'طبيعي', keywords: ['organic', 'plant', 'عضوي', 'نبات'] },
  { name: 'Sun', icon: Sun, category: 'products', label: 'Summer', labelAr: 'صيفي', keywords: ['summer', 'hot', 'صيف', 'شمس'] },
  { name: 'Flower2', icon: Flower2, category: 'products', label: 'Flowers', labelAr: 'زهور', keywords: ['gift', 'plant', 'ورد', 'هدايا'] },
  { name: 'PawPrint', icon: PawPrint, category: 'products', label: 'Pets', labelAr: 'حيوانات أليفة', keywords: ['animals', 'pet', 'حيوان'] },
  { name: 'Backpack', icon: Backpack, category: 'products', label: 'Bags', labelAr: 'حقائب', keywords: ['bag', 'travel', 'حقيبة', 'سفر'] },
  { name: 'Luggage', icon: Luggage, category: 'products', label: 'Travel Gear', labelAr: 'مستلزمات سفر', keywords: ['travel', 'trip', 'سفر', 'رحلات'] },
  { name: 'Handbag', icon: Handbag, category: 'products', label: 'Handbags', labelAr: 'شنط نسائية', keywords: ['bag', 'women', 'شنطة', 'نسائي'] },
  { name: 'Image', icon: Image, category: 'products', label: 'Digital Products', labelAr: 'منتجات رقمية', keywords: ['digital', 'download', 'رقمي', 'تحميل'] },

  // -------------------------------------------------------------- shipping
  { name: 'Truck', icon: Truck, category: 'shipping', label: 'Delivery', labelAr: 'توصيل', keywords: ['shipping', 'courier', 'شحن', 'مندوب'] },
  { name: 'MapPin', icon: MapPin, category: 'shipping', label: 'Location', labelAr: 'الموقع', keywords: ['address', 'place', 'عنوان', 'موقع'] },
  { name: 'MapPinned', icon: MapPinned, category: 'shipping', label: 'Track Order', labelAr: 'تتبع الطلب', keywords: ['tracking', 'order', 'تتبع', 'طلب'] },
  { name: 'Timer', icon: Timer, category: 'shipping', label: 'Fast Delivery', labelAr: 'توصيل سريع', keywords: ['fast', 'express', 'سريع', 'فوري'] },
  { name: 'Clock', icon: Clock, category: 'shipping', label: 'Delivery Time', labelAr: 'وقت التوصيل', keywords: ['time', 'hours', 'وقت', 'ساعات'] },
  { name: 'CalendarDays', icon: CalendarDays, category: 'shipping', label: 'Delivery Date', labelAr: 'موعد التوصيل', keywords: ['date', 'schedule', 'تاريخ', 'موعد'] },
  { name: 'CalendarCheck', icon: CalendarCheck, category: 'shipping', label: 'On Time', labelAr: 'في الموعد', keywords: ['scheduled', 'confirmed', 'مؤكد', 'مجدول'] },
  { name: 'RotateCcw', icon: RotateCcw, category: 'shipping', label: 'Returns', labelAr: 'إرجاع', keywords: ['return', 'refund', 'استرجاع', 'استرداد'] },
  { name: 'RefreshCcw', icon: RefreshCcw, category: 'shipping', label: 'Exchange', labelAr: 'استبدال', keywords: ['exchange', 'swap', 'تبديل'] },
  { name: 'ArrowLeftRight', icon: ArrowLeftRight, category: 'shipping', label: 'Two-way Shipping', labelAr: 'شحن ذهاب وعودة', keywords: ['both ways', 'exchange', 'ذهاب وعودة'] },
  { name: 'Undo2', icon: Undo2, category: 'shipping', label: 'Refund', labelAr: 'استرداد', keywords: ['money back', 'return', 'استرجاع', 'استرداد'] },
  { name: 'Plane', icon: Plane, category: 'shipping', label: 'Air Shipping', labelAr: 'شحن جوي', keywords: ['air', 'flight', 'طيران', 'جوي'] },
  { name: 'Ship', icon: Ship, category: 'shipping', label: 'Sea Shipping', labelAr: 'شحن بحري', keywords: ['sea', 'cargo', 'بحري', 'سفينة'] },
  { name: 'Route', icon: Route, category: 'shipping', label: 'Order Tracking', labelAr: 'تتبع الشحنة', keywords: ['tracking', 'path', 'مسار', 'تتبع'] },
  { name: 'Navigation', icon: Navigation, category: 'shipping', label: 'Local Delivery', labelAr: 'توصيل محلي', keywords: ['direction', 'local', 'اتجاه', 'محلي'] },
  { name: 'Compass', icon: Compass, category: 'shipping', label: 'Worldwide', labelAr: 'شحن دولي', keywords: ['international', 'global', 'عالمي', 'دولي'] },

  // -------------------------------------------------------------- payments
  { name: 'Wallet', icon: Wallet, category: 'payments', label: 'Wallet', labelAr: 'محفظة', keywords: ['money', 'balance', 'رصيد', 'مال'] },
  { name: 'CreditCard', icon: CreditCard, category: 'payments', label: 'Card Payment', labelAr: 'دفع بالبطاقة', keywords: ['card', 'visa', 'mada', 'بطاقة', 'مدى'] },
  { name: 'Banknote', icon: Banknote, category: 'payments', label: 'Cash', labelAr: 'نقداً', keywords: ['cash', 'money', 'نقد', 'كاش'] },
  { name: 'Coins', icon: Coins, category: 'payments', label: 'Cashback', labelAr: 'كاش باك', keywords: ['coins', 'points', 'استرداد نقدي', 'نقاط'] },
  { name: 'HandCoins', icon: HandCoins, category: 'payments', label: 'Pay on Delivery', labelAr: 'الدفع عند الاستلام', keywords: ['cod', 'cash on delivery', 'عند الاستلام'] },
  { name: 'PiggyBank', icon: PiggyBank, category: 'payments', label: 'Savings', labelAr: 'توفير', keywords: ['save', 'budget', 'ادخار', 'ميزانية'] },
  { name: 'Receipt', icon: Receipt, category: 'payments', label: 'Invoice', labelAr: 'فاتورة', keywords: ['bill', 'invoice', 'حساب', 'فاتورة'] },
  { name: 'ReceiptText', icon: ReceiptText, category: 'payments', label: 'Bill', labelAr: 'سند دفع', keywords: ['receipt', 'payment', 'إيصال', 'دفع'] },
  { name: 'ScanLine', icon: ScanLine, category: 'payments', label: 'Scan & Pay', labelAr: 'دفع بالباركود', keywords: ['barcode', 'scan', 'باركود', 'مسح'] },
  { name: 'QrCode', icon: QrCode, category: 'payments', label: 'QR Payment', labelAr: 'دفع بالرمز', keywords: ['qr', 'code', 'رمز', 'باركود'] },

  // ----------------------------------------------------------------- trust
  { name: 'ShieldCheck', icon: ShieldCheck, category: 'trust', label: 'Secure', labelAr: 'دفع آمن', keywords: ['secure', 'payment', 'أمان', 'حماية'] },
  { name: 'Shield', icon: Shield, category: 'trust', label: 'Protection', labelAr: 'حماية', keywords: ['safe', 'guard', 'أمان', 'درع'] },
  { name: 'BadgeCheck', icon: BadgeCheck, category: 'trust', label: 'Authentic', labelAr: 'أصلي', keywords: ['original', 'genuine', 'أصلي', 'موثوق'] },
  { name: 'CircleCheck', icon: CircleCheck, category: 'trust', label: 'Confirmed', labelAr: 'مؤكد', keywords: ['done', 'complete', 'مكتمل', 'تم'] },
  { name: 'CircleCheckBig', icon: CircleCheckBig, category: 'trust', label: 'Approved', labelAr: 'معتمد', keywords: ['verified', 'approved', 'موثوق', 'معتمد'] },
  { name: 'Lock', icon: Lock, category: 'trust', label: 'Privacy', labelAr: 'خصوصية', keywords: ['secure', 'private', 'أمان', 'خصوصية'] },
  { name: 'KeyRound', icon: KeyRound, category: 'trust', label: 'Account Access', labelAr: 'وصول آمن', keywords: ['key', 'login', 'مفتاح', 'دخول'] },
  { name: 'Headset', icon: Headset, category: 'trust', label: 'Support', labelAr: 'دعم العملاء', keywords: ['support', 'help', 'خدمة العملاء', 'مساعدة'] },
  { name: 'MessageCircle', icon: MessageCircle, category: 'trust', label: 'Chat', labelAr: 'محادثة', keywords: ['chat', 'whatsapp', 'واتساب', 'دردشة'] },
  { name: 'MessageSquare', icon: MessageSquare, category: 'trust', label: 'Messages', labelAr: 'رسائل', keywords: ['sms', 'text', 'رسالة', 'نص'] },
  { name: 'PhoneCall', icon: PhoneCall, category: 'trust', label: 'Call Us', labelAr: 'اتصل بنا', keywords: ['phone', 'call', 'هاتف', 'اتصال'] },
  { name: 'Mail', icon: Mail, category: 'trust', label: 'Email', labelAr: 'بريد إلكتروني', keywords: ['email', 'message', 'بريد', 'رسالة'] },
  { name: 'Send', icon: Send, category: 'trust', label: 'Fast Response', labelAr: 'رد سريع', keywords: ['send', 'reply', 'إرسال', 'رد'] },
  { name: 'LifeBuoy', icon: LifeBuoy, category: 'trust', label: 'Help Center', labelAr: 'مركز المساعدة', keywords: ['help', 'support', 'مساعدة', 'دعم'] },
  { name: 'HeartHandshake', icon: HeartHandshake, category: 'trust', label: 'Care', labelAr: 'اهتمام', keywords: ['care', 'love', 'رعاية', 'حب'] },
  { name: 'Handshake', icon: Handshake, category: 'trust', label: 'Trusted Partner', labelAr: 'شريك موثوق', keywords: ['deal', 'partner', 'اتفاق', 'شريك'] },
  { name: 'Users', icon: Users, category: 'trust', label: 'Customers', labelAr: 'العملاء', keywords: ['team', 'community', 'عملاء', 'مجتمع'] },
  { name: 'UserCheck', icon: UserCheck, category: 'trust', label: 'Verified Buyer', labelAr: 'عميل موثوق', keywords: ['buyer', 'verified', 'مشتري', 'موثوق'] },
  { name: 'UserPlus', icon: UserPlus, category: 'trust', label: 'New Customer', labelAr: 'عميل جديد', keywords: ['join', 'signup', 'تسجيل', 'جديد'] },
  { name: 'Smile', icon: Smile, category: 'trust', label: 'Satisfaction', labelAr: 'رضا العملاء', keywords: ['happy', 'smile', 'سعادة', 'رضا'] },
  { name: 'SmilePlus', icon: SmilePlus, category: 'trust', label: 'Happy Customer', labelAr: 'عميل سعيد', keywords: ['happy', 'joy', 'سعيد', 'فرح'] },
  { name: 'ThumbsUp', icon: ThumbsUp, category: 'trust', label: 'Recommended', labelAr: 'موصى به', keywords: ['like', 'recommend', 'إعجاب', 'توصية'] },
  { name: 'Award', icon: Award, category: 'trust', label: 'Quality', labelAr: 'جودة', keywords: ['quality', 'prize', 'جائزة', 'تميز'] },
  { name: 'Medal', icon: Medal, category: 'trust', label: 'Best Seller', labelAr: 'الأكثر مبيعاً', keywords: ['best', 'seller', 'مبيعات', 'الأفضل'] },
  { name: 'Trophy', icon: Trophy, category: 'trust', label: 'Top Rated', labelAr: 'الأعلى تقييماً', keywords: ['winner', 'top', 'فائز', 'الأول'] },

  // ------------------------------------------------------------ engagement
  { name: 'Heart', icon: Heart, category: 'engagement', label: 'Wishlist', labelAr: 'المفضلة', keywords: ['love', 'favorite', 'قلب', 'مفضلة'] },
  { name: 'Repeat', icon: Repeat, category: 'engagement', label: 'Buy Again', labelAr: 'إعادة الشراء', keywords: ['repeat', 'again', 'كرر', 'إعادة'] },
  { name: 'Target', icon: Target, category: 'engagement', label: 'Loyalty Points', labelAr: 'نقاط الولاء', keywords: ['points', 'reward', 'مكافآت', 'نقاط'] },
  { name: 'TrendingUp', icon: TrendingUp, category: 'engagement', label: 'Best Selling', labelAr: 'الأكثر رواجاً', keywords: ['trending', 'growth', 'رائج', 'نمو'] },
  { name: 'Rocket', icon: Rocket, category: 'engagement', label: 'New Launch', labelAr: 'إطلاق جديد', keywords: ['launch', 'new', 'جديد', 'انطلاق'] },
  { name: 'Lightbulb', icon: Lightbulb, category: 'engagement', label: 'Tips', labelAr: 'نصائح', keywords: ['idea', 'tip', 'فكرة', 'نصيحة'] },
  { name: 'Bell', icon: Bell, category: 'engagement', label: 'Updates', labelAr: 'تحديثات', keywords: ['notification', 'news', 'إشعار', 'أخبار'] },
  { name: 'Sparkles', icon: Sparkles, category: 'engagement', label: 'New Arrival', labelAr: 'وصل حديثاً', keywords: ['new', 'shine', 'جديد', 'لمعان'] },
  { name: 'Share2', icon: Share2, category: 'engagement', label: 'Refer a Friend', labelAr: 'دعوة صديق', keywords: ['share', 'referral', 'مشاركة', 'إحالة'] },
  { name: 'Sunrise', icon: Sunrise, category: 'engagement', label: 'Daily Offers', labelAr: 'عروض يومية', keywords: ['morning', 'daily', 'يومي', 'صباح'] },
  { name: 'Globe', icon: Globe, category: 'engagement', label: 'International', labelAr: 'عالمي', keywords: ['world', 'global', 'عالم', 'دولي'] },
  { name: 'Languages', icon: Languages, category: 'engagement', label: 'Multilingual', labelAr: 'متعدد اللغات', keywords: ['language', 'translate', 'لغة', 'ترجمة'] },
]

/** Icons that existed in earlier versions. They stay resolvable for saved templates. */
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
const CANONICAL_NAME_BY_NORMALIZED_KEY = new Map<string, string>()

for (const [name, icon] of Object.entries(LEGACY_ICONS)) {
  ICON_BY_NORMALIZED_KEY.set(normalizeIconKey(name), icon)
}

for (const option of VITRINE_ICONS) {
  ICON_BY_NORMALIZED_KEY.set(normalizeIconKey(option.name), option.icon)
  CANONICAL_NAME_BY_NORMALIZED_KEY.set(normalizeIconKey(option.name), option.name)
}

/**
 * Turns legacy / lower-case / camelCase names (tag, shieldCheck, shoppingBag)
 * into the canonical PascalCase names used by the current catalog.
 */
export function resolveVitrineIconName(name: string | undefined | null): string {
  const raw = String(name || '').trim()
  if (!raw) return ''
  return CANONICAL_NAME_BY_NORMALIZED_KEY.get(normalizeIconKey(raw)) || raw
}

export function getVitrineIcon(name: string | undefined | null): LucideIcon | undefined {
  const raw = String(name || '').trim()
  if (!raw) return undefined
  return ICON_BY_NORMALIZED_KEY.get(normalizeIconKey(raw))
}
