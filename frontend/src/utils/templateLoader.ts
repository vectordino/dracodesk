/**
 * Dynamic Template Loader
 * محمل القوالب الديناميكي
 * 
 * Handles lazy loading of templates based on user selection
 * يتعامل مع التحميل البطيء للقوالب بناءً على اختيار المستخدم
 * 
 * @package DracoDesk
 * @since 1.0.0
 */

export interface TemplateModule {
  default: React.ComponentType<any>;
}

export interface TemplateConfig {
  id: string;
  name: string;
  type: string;
  source: 'core' | 'addon';
  version: string;
  module?: string;      // For core templates
  js_url?: string;      // For add-on templates
  css_url?: string;     // For add-on templates
}

/**
 * Load a registration form template dynamically
 * تحميل نموذج تسجيل بشكل ديناميكي
 * 
 * @param templateId Template ID
 * @returns Promise<React.ComponentType>
 */
export async function loadRegistrationTemplate(
  templateId: string
): Promise<React.ComponentType<any>> {
  try {
    // 11.2-تسجيل: الأساسي سكونياً وحده؛ المدفوعة الستة من ناقل المدفوعة
    // (تُملؤه حزمة auth-templates)، ثم مسار السجل الموطّن، ثم الأساسي.
    if (templateId === 'basic_registration') {
      const module = await import('../forms/AuthForm_basic/main');
      return module.default;
    }
    try {
      const w = window as unknown as { DracoDeskPro?: { authTemplates?: { forms?: Record<string, unknown> } } };
      const c = w?.DracoDeskPro?.authTemplates?.forms?.[templateId];
      if (typeof c === 'function') return c as React.ComponentType<any>;
    } catch {
      /* ignore */
    }
    // Try to load as add-on template
    // محاولة التحميل كقالب إضافي
    const module = await loadAddonTemplate(templateId, 'registration_form');
    return module.default;
  } catch (error) {
    console.error('Failed to load registration template:', templateId, error);
    // Fallback to basic (Basic Glow) template
    // العودة للقالب الافتراضي
    const fallback = await import('../forms/AuthForm_basic/main');
    return fallback.default;
  }
}

/**
 * Load a dashboard template dynamically
 * تحميل لوحة تحكم بشكل ديناميكي
 * 
 * @param templateId Template ID
 * @returns Promise<React.ComponentType>
 */
/**
 * 11.2-لوحة: القوالب المدفوعة (lumina/glass) تعيش في حزمة
 * المدفوعة وتُعرَض على الناقل المشترك `window.DracoDeskPro.dashboardTemplates`
 * (نفس نمط شات العميل q10-9/د: قراءة دفاعية + حدث جاهزية، بلا بنية جديدة).
 * المجانية تستورد الافتراضي وVellum سكونياً — أي قالب آخر يُقرأ من الناقل،
 * وعند غيابه يُنتظر قليلاً (سباق الإقلاع المتبقي) ثم يُسقَط للافتراضي.
 */
export const DASHBOARD_TEMPLATES_READY_EVENT = 'dracodesk-dashboard-templates-ready';

export function getInjectedDashboardTemplate(templateId: string): React.ComponentType<any> | null {
  try {
    const w = window as unknown as { DracoDeskPro?: { dashboardTemplates?: Record<string, unknown> } };
    const c = w?.DracoDeskPro?.dashboardTemplates?.[templateId];
    return typeof c === 'function' ? (c as React.ComponentType<any>) : null;
  } catch {
    return null;
  }
}

/**
 * Did the dashboard add-on bundle already finish evaluating? The bundle sets
 * `DracoDeskPro.dashboardTemplatesReady` AFTER filling the bus, so a ready flag
 * with no component means the bundle is loaded but genuinely lacks this id —
 * waiting more is pointless.
 */
function bundleRegisteredMarker(): boolean {
  try {
    const w = window as unknown as { DracoDeskPro?: { dashboardTemplatesReady?: boolean } };
    return Boolean(w?.DracoDeskPro?.dashboardTemplatesReady);
  } catch {
    return false;
  }
}

/**
 * Field reality (q11-8): the paid bundle normally evaluates before the free
 * loader asks (script dependency). But on slow hosts / cold cache it can
 * still be in flight — and older WP builds may drop `type="module"` on the
 * enqueued tag, aborting it entirely. So gate on the bundle's ready marker,
 * listen for its readiness event, and poll well past the boot race (6s max)
 * before giving up to the recovery path.
 */
async function waitForInjectedDashboardTemplate(templateId: string, timeoutMs = 6000): Promise<React.ComponentType<any> | null> {
  const immediate = getInjectedDashboardTemplate(templateId);
  if (immediate) return immediate;
  if (bundleRegisteredMarker()) {
    // Bundle evaluated but doesn't publish this id — no amount of waiting helps.
    return null;
  }
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 150));
    const found = getInjectedDashboardTemplate(templateId);
    if (found) return found;
    if (bundleRegisteredMarker()) {
      // Just finished evaluating: one last synchronous look, then stop.
      return getInjectedDashboardTemplate(templateId);
    }
  }
  return getInjectedDashboardTemplate(templateId);
}

export async function loadDashboardTemplate(
  templateId: string
): Promise<React.ComponentType<any>> {
  try {
    // The free core statically bundles the default template and Vellum.
    if (templateId === 'default_dashboard') {
      const module = await import('../customer/templates/default/Dashboard');
      return module.default;
    }
    if (templateId === 'vellum') {
      const module = await import('../customer/templates/Vellum/VellumDashboard');
      return module.default;
    }

    // Paid templates: injected by the add-on bundle (11.2-لوحة).
    const injected = await waitForInjectedDashboardTemplate(templateId);
    if (injected) return injected;

    // Recovery path (q11-8): the PHP enqueue can legitimately miss — page
    // builders echoing the shortcode outside $post->post_content, older WP
    // printing the module tag without `type="module"`, a transient cache
    // wiping the add-on directory. The localized registry ALWAYS carries the
    // bundle URL (no provider check there by design), so re-loading it from
    // here self-heals the page. The module flag keeps provider state
    // authoritative — recovery never bypasses a locked license.
    if (!isDashboardExtraUnlocked()) {
      throw new Error(`Paid dashboard templates locked (provider absent): ${templateId}`);
    }
    const module = await loadAddonTemplate(templateId, 'dashboard');
    return module.default;
  } catch (error) {
    console.error('Failed to load dashboard template:', templateId, error);
    // Fallback to default
    // العودة للقالب الافتراضي
    const fallback = await import('../customer/templates/default/Dashboard');
    return fallback.default;
  }
}

/**
 * Client-side mirror of the PHP provider gate: the localized runtime carries
 * module flags (dracodesk_get_modules_runtime()). Absent flag (older
 * free build) = don't add a new lock — the PHP gate remains the authority.
 */
function isDashboardExtraUnlocked(): boolean {
  try {
    const w = window as unknown as { DracoDeskPro?: { modules?: Record<string, unknown> } };
    const flag = w?.DracoDeskPro?.modules?.['dashboard_templates_extra'];
    if (flag === 1 || flag === true) return true;
    if (flag === 0 || flag === false) return false;
  } catch {
    /* treat as unlocked */
  }
  return true;
}

/**
 * Load an add-on template
 * تحميل قالب من إضافة خارجية
 *
 * Add-on templates are loaded via external script tags
 * يتم تحميل قوالب الإضافات عبر وسوم script خارجية
 *
 * @param templateId Template ID
 * @param templateType Template type
 * @returns Promise<TemplateModule>
 */
async function loadAddonTemplate(
  templateId: string,
  templateType: string
): Promise<TemplateModule> {
  // Get template info from global config
  // الحصول على معلومات القالب من الإعدادات العامة
  const templateRegistry = (window as any).DracoDeskTemplates || {};
  const template: TemplateConfig = templateRegistry[templateId];

  if (!template) {
    throw new Error(`Add-on template not found: ${templateId}`);
  }

  if (template.source !== 'addon') {
    throw new Error(`Template is not an add-on: ${templateId}`);
  }

  // Ensure js_url is present
  // التأكد من وجود js_url
  if (!template.js_url) {
    throw new Error(`Add-on template missing js_url: ${templateId}`);
  }

  // Load external JS file
  // تحميل ملف JS الخارجي
  await loadScript(template.js_url);

  // Registration forms publish on their own bus (`authTemplates.forms`) from
  // the same add-on bundle. Check it before the legacy global so the recovery
  // path works for every paid auth form, Prism included.
  if (templateType === 'registration_form') {
    try {
      const w = window as unknown as {
        DracoDeskPro?: { authTemplates?: { forms?: Record<string, unknown> } };
      };
      const injected = w?.DracoDeskPro?.authTemplates?.forms?.[templateId];
      if (typeof injected === 'function') {
        return { default: injected as React.ComponentType<any> };
      }
    } catch {
      /* ignore */
    }
  }

  // Check if CSS is needed
  // التحقق من الحاجة لتحميل CSS
  if (template.css_url) {
    await loadStylesheet(template.css_url);
  }

  // The dashboard add-on bundle publishes on the shared bus
  // (`DracoDeskPro.dashboardTemplates`, same as customer-chat) — check it
  // FIRST. `DracoDeskAddonTemplates` is the legacy registration global kept
  // for backward compatibility with old add-on builds only.
  const viaBus = getInjectedDashboardTemplate(templateId);
  if (viaBus) {
    return { default: viaBus };
  }

  // Template should register itself in window.DracoDeskAddonTemplates
  // يجب أن يسجل القالب نفسه في window.DracoDeskAddonTemplates
  const addonTemplates = (window as any).DracoDeskAddonTemplates || {};
  const component = addonTemplates[templateId];

  if (!component) {
    throw new Error(`Add-on template did not register: ${templateId}`);
  }

  return { default: component };
}

/**
 * Dynamically load a script
 * تحميل سكريبت بشكل ديناميكي
 * 
 * @param url Script URL
 * @returns Promise<void>
 */
function loadScript(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    // Check if already loaded — match on the base URL because the enqueued
    // tag and the registry URL can differ only in the `?ver=` cache buster.
    // التحقق من التحميل المسبق
    const baseUrl = String(url).split('?')[0];
    const scripts = document.querySelectorAll('script[src]');
    let existingScript: HTMLScriptElement | null = null;
    for (let i = 0; i < scripts.length; i++) {
      const src = (scripts[i] as HTMLScriptElement).src || '';
      if (src.split('?')[0] === baseUrl) {
        existingScript = scripts[i] as HTMLScriptElement;
        break;
      }
    }
    if (existingScript) {
      resolve();
      return;
    }

    const script = document.createElement('script');
    script.src = url;
    script.type = 'module';
    script.async = true;
    
    script.onload = () => {
      resolve();
    };
    
    script.onerror = () => {
      console.error('Failed to load add-on template script:', url);
      reject(new Error(`Failed to load script: ${url}`));
    };
    
    document.head.appendChild(script);
  });
}

/**
 * Dynamically load a stylesheet
 * تحميل ملف CSS بشكل ديناميكي
 * 
 * @param url CSS URL
 * @returns Promise<void>
 */
function loadStylesheet(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    // Match on the base URL — the enqueued tag and the registry URL can
    // differ only in the `?ver=` cache buster.
    // التحقق من التحميل المسبق
    const baseUrl = String(url).split('?')[0];
    const links = document.querySelectorAll('link[href]');
    let existingLink: HTMLLinkElement | null = null;
    for (let i = 0; i < links.length; i++) {
      const href = (links[i] as HTMLLinkElement).href || '';
      if (href.split('?')[0] === baseUrl) {
        existingLink = links[i] as HTMLLinkElement;
        break;
      }
    }
    if (existingLink) {
      resolve();
      return;
    }
    
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = url;
    
    link.onload = () => {
      resolve();
    };
    
    link.onerror = () => {
      console.error('Failed to load add-on template stylesheet:', url);
      reject(new Error(`Failed to load stylesheet: ${url}`));
    };
    
    document.head.appendChild(link);
  });
}

/**
 * Get template configuration from server
 * الحصول على إعدادات القالب من الخادم
 * 
 * @param templateId Template ID
 * @returns TemplateConfig | null
 */
export function getTemplateConfig(templateId: string): TemplateConfig | null {
  const templateRegistry = (window as any).DracoDeskTemplates || {};
  return templateRegistry[templateId] || null;
}

/**
 * Check if a template is available
 * التحقق من توفر قالب
 * 
 * @param templateId Template ID
 * @returns boolean
 */
export function isTemplateAvailable(templateId: string): boolean {
  const config = getTemplateConfig(templateId);
  return config !== null;
}
