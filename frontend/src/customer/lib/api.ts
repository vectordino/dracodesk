/**
 * عميل API الموحد لطبقة العميل (Customer API Client)
 *
 * هذه الطبقة تغلف كل تفاصيل التعامل مع WordPress REST API:
 * - بناء URL الصحيح (يدعم rest_route و pretty permalinks)
 * - ترويسات المصادقة (Bearer + X-DracoDesk-Token + X-Customer-Token)
 * - إعادة المحاولة التلقائية عند 401/403 (مرة واحدة بعد مهلة قصيرة)
 * - قراءة JSON بشكل آمن + توحيد معالجة الأخطاء
 *
 * مهم: لا يحتوي على أي كود تصميم (UI/JSX) — منطق نقي فقط.
 */

export type Query = Record<string, string | number | undefined | null>

export type ApiResult<T> =
  | { ok: true; data: T; raw: any; status: number }
  | { ok: false; error: string; code: string; status: number; raw: any }

/**
 * يبني URL صحيح لمسار REST.
 * يدعم كلاً من pretty permalinks و rest_route=... .
 */
export function buildRestUrl(base: string, route: string, query?: Query): string {
  const u = new URL(String(base))
  const r = route.replace(/^\/+/, '')
  if (u.searchParams.has('rest_route')) {
    const v = u.searchParams.get('rest_route') || '/'
    const joined = (v.endsWith('/') ? v : v + '/') + r
    u.searchParams.set('rest_route', joined)
  } else {
    const path = u.pathname.endsWith('/') ? u.pathname : u.pathname + '/'
    u.pathname = path + r
  }
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v === undefined || v === null) continue
      u.searchParams.set(k, String(v))
    }
  }
  return u.toString()
}

/** الترويسات الأساسية للقراءة (GET) — بدون Content-Type. */
function authHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    'X-DracoDesk-Token': token,
    'X-Customer-Token': token,
  }
}

/** الترويسات للكتابة (POST/PUT) — تشمل Content-Type. */
function writeHeaders(token: string): Record<string, string> {
  return {
    ...authHeaders(token),
    'Content-Type': 'application/json',
  }
}

/** أكواد تعني أن الجلسة انتهت/أُبطلت (حظر حساب أو حظر IP) وليست مجرد صلاحية. */
const SESSION_INVALID_CODES = new Set([
  'unauthorized',
  'banned',
  'invalid_token',
  'session_expired',
  'ip_banned',
])

/**
 * يبلّغ التطبيق بأن الجلسة لم تعد صالحة. الجذر (customer/main) يستمع لهذا الحدث
 * ويمسح التوكن ويعيد نموذج الدخول فوراً بدلاً من ترك اللوحة نصف محمّلة.
 */
function notifySessionInvalid(status: number, code: string): void {
  if (typeof window === 'undefined') return
  const authFailure = status === 401 || (status === 403 && SESSION_INVALID_CODES.has(code))
  if (!authFailure) return
  try {
    window.dispatchEvent(new CustomEvent('dracodesk-session-invalid', { detail: { status, code } }))
  } catch {
    /* ignore */
  }
}

/** قراءة JSON بشكل آمن من Response (يتسامح مع الاستجابات الفارغة/غير الصالحة). */
async function readJsonSafe(res: Response): Promise<any> {
  const raw = await res.text()
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

/**
 * ينفذ طلب fetch موحد مع إعادة محاولة تلقائية عند 401/403.
 *
 * @param base    عنوان API الأساسي
 * @param token   توكن العميل
 * @param route   مسار REST (مثل 'dracodesk/v1/customer/orders')
 * @param options خيارات الطلب (method, body, query)
 * @returns ApiResult — إما نجاح مع البيانات أو فشل مع رمز خطأ موحد
 */
export async function apiRequest<T = any>(
  base: string,
  token: string,
  route: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
    query?: Query
    body?: any
    retryOnAuth?: boolean
  } = {},
): Promise<ApiResult<T>> {
  const method = options.method || 'GET'
  const retryOnAuth = options.retryOnAuth !== false
  const url = buildRestUrl(base, route, options.query)

  const headers =
    method === 'GET' ? authHeaders(token) : writeHeaders(token)

  const doRequest = () =>
    fetch(url, {
      method,
      headers,
      credentials: 'include',
      ...(method !== 'GET' && options.body !== undefined
        ? { body: JSON.stringify(options.body) }
        : {}),
    })

  let res = await doRequest()

  // إعادة محاولة واحدة بعد مهلة قصيرة عند 401/403 (نفس سلوك التبويبات الأصلية)
  if (retryOnAuth && (res.status === 401 || res.status === 403)) {
    await new Promise((resolve) => setTimeout(resolve, 600))
    res = await doRequest()
  }

  const j = await readJsonSafe(res)

  if (j && j.success) {
    return { ok: true, data: (j.data ?? null) as T, raw: j, status: res.status }
  }

  const code = String(j?.error || j?.message || '').trim() || `HTTP ${res.status}`
  notifySessionInvalid(res.status, code)
  return {
    ok: false,
    error: code,
    code,
    status: res.status,
    raw: j,
  }
}

/**
 * رفع ملف عبر FormData مع تتبع التقدم (XMLHttpRequest).
 * يُستخدم للمرفقات والصور الرمزية.
 *
 * @returns ApiResult يحتوي على attachments (مصفوفة {id, url})
 */
export function apiUpload(
  base: string,
  token: string,
  route: string,
  formData: FormData,
  options: {
    query?: Query
    onProgress?: (percent: number) => void
  } = {},
): Promise<ApiResult<any>> {
  const url = buildRestUrl(base, route, options.query)

  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', url)
    xhr.withCredentials = true
    xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.setRequestHeader('X-DracoDesk-Token', token)
    xhr.setRequestHeader('X-Customer-Token', token)

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && options.onProgress) {
        options.onProgress((e.loaded / e.total) * 100)
      }
    }

    xhr.onload = () => {
      let payload: any = null
      try {
        payload = JSON.parse(xhr.responseText || '{}')
      } catch {
        payload = null
      }

      if (payload && payload.success) {
        resolve({
          ok: true,
          data: payload.data ?? payload.attachments ?? null,
          raw: payload,
          status: xhr.status,
        })
      } else {
        const code = String(payload?.error || payload?.message || '').trim() || `HTTP ${xhr.status}`
        notifySessionInvalid(xhr.status, code)
        resolve({ ok: false, error: code, code, status: xhr.status, raw: payload })
      }
    }

    xhr.onerror = () => {
      resolve({ ok: false, error: 'network_error', code: 'network_error', status: 0, raw: null })
    }

    xhr.send(formData)
  })
}

/**
 * نسخة مبسطة من apiRequest لا تُعيد المحاولة، مخصصة للطلبات الصامتة
 * (مثل تأشير القراءة، heartbeat) حيث لا يهم فشلها.
 */
export async function apiFireAndForget(
  base: string,
  token: string,
  route: string,
  options: { method?: 'GET' | 'POST'; body?: any; query?: Query } = {},
): Promise<void> {
  try {
    await apiRequest(base, token, route, { ...options, retryOnAuth: false })
  } catch {
    // تجاهل — هذا الطلب ناري (fire-and-forget)
  }
}