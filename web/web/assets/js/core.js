export const $ = (selector, root = document) => root.querySelector(selector);
export const money = value => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value || 0);
export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const dateTime = value => value ? new Date(value).toLocaleString('vi-VN') : '—';
export const state = { user: null, csrf: '', products: [], categories: [], brands: [], skin_types: [], settings: {}, content: [], promotions: [], cart: [], favorites: [], coupon: '' };

export class ApiError extends Error {
  constructor(message, status = 0, code = '') { super(message); this.status = status; this.code = code; }
}

export async function api(path, method = 'GET', data) {
  let response;
  try {
    response = await fetch('/api' + path, {
      method, credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': state.csrf },
      ...(data === undefined ? {} : { body: JSON.stringify(data) })
    });
  } catch {
    throw new ApiError('Chưa kết nối được cửa hàng. Vui lòng thử lại sau một chút.', 0, 'NETWORK_ERROR');
  }
  let result;
  try { result = await response.json(); }
  catch { throw new ApiError('Chưa tải được dữ liệu cửa hàng. Vui lòng thử lại.', response.status, 'INVALID_RESPONSE'); }
  if (!response.ok) throw new ApiError(result.error || 'Không thể thực hiện. Vui lòng thử lại.', response.status, result.code);
  return result;
}

let timer;
export function toast(message) {
  $('#toast').textContent = message;
  $('#toast').classList.add('visible');
  clearTimeout(timer);
  timer = setTimeout(() => $('#toast').classList.remove('visible'), 4500);
}

export function openModal(html, wide = false) {
  const modal = $('#modal');
  modal.classList.toggle('wide', wide);
  $('#modal-content').innerHTML = html;
  if (!modal.open) modal.showModal();
  $('#modal-content').scrollTop = 0;
}

export function closeModal() {
  $('#modal').close();
  if (location.hash.startsWith('#product/')) {
    history.replaceState(null, '', '#products');
  }
}

export async function action(control, callback) {
  if (control?.dataset.busy) return;
  if (control) { control.dataset.busy = 'true'; control.disabled = true; control.setAttribute('aria-busy', 'true'); }
  const form = control?.closest('form');
  const error = form?.querySelector('.form-error');
  if (error) error.textContent = '';
  try { return await callback(); }
  catch (errorValue) {
    const message = errorValue.message;
    if (error) { error.textContent = message; error.focus(); }
    else toast(message);
  } finally {
    if (control) { delete control.dataset.busy; control.disabled = false; control.removeAttribute('aria-busy'); }
  }
}

export const formData = form => Object.fromEntries(new FormData(form));
export const formError = '<p class="form-error" role="alert" tabindex="-1"></p>';
export const field = (name, label, value = '', type = 'text', attrs = '') => `<label>${escapeHtml(label)}<input name="${name}" type="${type}" value="${escapeHtml(value)}" ${attrs}></label>`;
export const empty = text => `<div class="empty">${escapeHtml(text)}</div>`;
export const labels = {
  pending: 'Chờ xác nhận', confirmed: 'Đã xác nhận', shipping: 'Đang giao', delivered: 'Đã giao', cancelled: 'Đã hủy', returned: 'Đã trả hàng',
  unpaid: 'Chưa thanh toán', paid: 'Đã thanh toán', refund_pending: 'Chờ hoàn tiền', refunded: 'Đã hoàn tiền',
  approved: 'Đã duyệt', rejected: 'Từ chối', completed: 'Hoàn tất', open: 'Chờ trả lời', answered: 'Đã trả lời',
  customer: 'Khách hàng', staff: 'Nhân viên', admin: 'Quản trị viên', cod: 'Thanh toán khi nhận hàng', bank: 'Chuyển khoản', qr: 'Quét mã QR (VietQR)',
  refund: 'Trả hàng / hoàn tiền', exchange: 'Đổi sản phẩm'
};
export const status = value => `<span class="status status-${escapeHtml(value)}">${escapeHtml(labels[value] || value)}</span>`;

export async function refreshCatalog() {
  Object.assign(state, await api('/catalog'));
  document.dispatchEvent(new CustomEvent('catalog-updated'));
}

export async function refreshAccount() {
  Object.assign(state, await api('/session'));
  if (state.user) {
    const [cart, favorites] = await Promise.all([api('/cart'), api('/favorites')]);
    state.cart = cart.items;
    state.favorites = favorites.items;
  } else {
    state.cart = []; state.favorites = []; state.coupon = '';
  }
  const avatarSvg = '<svg class="icon" aria-hidden="true" focusable="false"><use href="/assets/icons.svg#user"></use></svg>';
  $('#account-btn').classList.toggle('is-logged', Boolean(state.user));
  $('#account-btn').innerHTML = `<span class="user-avatar" aria-hidden="true">${avatarSvg}</span><span class="account-label">${escapeHtml(state.user ? state.user.name : 'Tài khoản')}</span>`;
  $('#admin-btn').hidden = !['admin', 'staff'].includes(state.user?.role);
  updateCartCount();
  document.dispatchEvent(new CustomEvent('account-updated'));
}

export function updateCartCount() { $('#cart-count').textContent = state.cart.reduce((sum, row) => sum + row.qty, 0); }
export function requireLogin() {
  if (state.user) return true;
  document.dispatchEvent(new CustomEvent('show-login'));
  toast('Đăng nhập để lưu giỏ hàng và ưu đãi của bạn.');
  return false;
}
