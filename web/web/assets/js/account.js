import { api, state, escapeHtml as e, openModal, closeModal, toast, formData, formError, field, action, refreshAccount, dateTime, status, labels, empty } from './core.js';
import { icon } from './icons.js';

export function showLogin(mode = 'login') {
  const register = mode === 'register';
  openModal(`<div class="auth-intro"><span class="eyebrow">MỘT GÓC RIÊNG CỦA BẠN</span><h2>${register ? 'Hẹn một ngày rạng rỡ ♡' : 'Mây chào bạn ♡'}</h2><p>Lưu những món yêu thích, theo dõi đơn và nhận quà sinh nhật.</p></div>
    <div class="tabs"><button data-auth="login" class="${register ? '' : 'active'}">Đăng nhập</button><button data-auth="register" class="${register ? 'active' : ''}">Đăng ký</button></div>
    <form id="auth-form" data-mode="${mode}" class="checkout-form">
      ${register ? field('name', 'Họ và tên', '', 'text', 'required minlength="2" maxlength="80" autocomplete="name"') : ''}
      ${field('email', register ? 'Email' : 'Email hoặc tài khoản', '', register ? 'email' : 'text', `required maxlength="254" autocomplete="${register ? 'email' : 'username'}"`)}
      ${field('password', 'Mật khẩu', '', 'password', `required minlength="${register ? 8 : 1}" maxlength="128" autocomplete="${register ? 'new' : 'current'}-password"`)}
      ${register ? field('birthday', 'Ngày sinh (để nhận ưu đãi sinh nhật)', '', 'date', `max="${new Date().toLocaleDateString('en-CA')}"`) + '<small>Ngày sinh được ghi nhận một lần. Bạn có thể bổ sung sau trong hồ sơ.</small>' : ''}
      ${formError}<button class="primary" type="submit">${register ? 'Tạo tài khoản' : 'Đăng nhập'} ${icon('arrow-right')}</button>
    </form>`);
}

export function showProfile() {
  if (!state.user) return showLogin();
  const u = state.user;
  openModal(`<div class="section-heading profile-header"><div class="profile-identity"><span class="user-avatar user-avatar-lg" aria-hidden="true">${icon('user')}</span><div><span class="eyebrow">TÀI KHOẢN CỦA BẠN · ${e((labels[u.role] || u.role).toUpperCase())}</span><h2>Xin chào, ${e(u.name)} ♡</h2></div></div><button class="secondary" id="logout-btn">Đăng xuất</button></div>
    <div class="tabs"><button data-account-tab="profile" class="active">Hồ sơ</button><button data-account-tab="password">Đổi mật khẩu</button><button id="my-support-btn">Yêu cầu hỗ trợ</button></div>
    ${state.settings.birthday_enabled ? `<div class="notice">Sinh nhật tháng ${u.birthday ? Number(u.birthday.slice(5, 7)) : 'của bạn'}: dùng mã <b>SINHNHAT</b>, giảm ${state.settings.birthday_percent}%, tối đa ${new Intl.NumberFormat('vi-VN').format(state.settings.birthday_cap)}đ, một lần mỗi năm.</div>` : ''}
    <form id="profile-form" class="checkout-form">${field('name', 'Họ tên', u.name, 'text', 'required minlength="2" maxlength="80"')}
      ${field('email_display', 'Email', u.email, 'email', 'disabled')}${field('phone', 'Số điện thoại', u.phone, 'tel', 'maxlength="20"')}
      ${field('address', 'Địa chỉ', u.address, 'text', 'maxlength="400"')}${field('birthday', 'Ngày sinh', u.birthday, 'date', u.birthday ? 'readonly' : '')}
      ${formError}<button type="submit" class="primary">Lưu thông tin</button></form>`);
}

function passwordForm() {
  openModal(`<h2>Đổi mật khẩu</h2><form id="password-form" class="checkout-form">
    ${field('current_password', 'Mật khẩu hiện tại', '', 'password', 'required autocomplete="current-password"')}
    ${field('password', 'Mật khẩu mới', '', 'password', 'required minlength="8" maxlength="128" autocomplete="new-password"')}
    ${formError}<button class="primary">Cập nhật mật khẩu</button></form>`);
}

export async function showSupport() {
  const s = state.settings;
  openModal(`<span class="eyebrow">MÂY LUÔN LẮNG NGHE</span><h2>Mình có thể giúp gì cho bạn?</h2>
    <p class="contact-details">${e(s.phone || 'Điện thoại đang cập nhật')}<br>${e(s.email || 'Email đang cập nhật')}<br>${e(s.address || 'Địa chỉ cửa hàng đang cập nhật')}</p>
    <form id="support-form" class="checkout-form">${field('name', 'Họ tên', state.user?.name, 'text', 'required minlength="2" maxlength="80"')}
    ${field('email', 'Email nhận liên hệ', state.user?.email, 'email', 'required')}<label>Bạn cần tư vấn gì?<textarea name="message" required minlength="10" maxlength="2000" rows="4"></textarea></label>
    ${formError}<button class="primary">Gửi đến Mây ♡</button></form>
    ${state.user ? '<button id="my-support-btn" class="text-button standalone">Xem yêu cầu đã gửi</button>' : '<p class="notice">Đăng nhập trước khi gửi để xem phản hồi ngay trên website.</p>'}`);
}

async function mySupport() {
  const { items } = await api('/support');
  openModal(`<h2>Yêu cầu hỗ trợ của bạn</h2>${items.length ? items.map(item => `<article class="order">${status(item.status)}<small>${dateTime(item.created_at)}</small><p>${e(item.message)}</p>${item.response ? `<div class="notice">Mây trả lời: ${e(item.response)}</div>` : ''}</article>`).join('') : empty('Bạn chưa gửi yêu cầu nào.')}`);
}

export function bindAccount() {
  document.addEventListener('show-login', () => showLogin());
  document.addEventListener('click', event => {
    const b = event.target.closest('button'); if (!b) return;
    if (b.id === 'account-btn') showProfile();
    if (b.dataset.auth) showLogin(b.dataset.auth);
    if (b.dataset.accountTab) b.dataset.accountTab === 'password' ? passwordForm() : showProfile();
    if (b.id === 'logout-btn') action(b, async () => { Object.assign(state, await api('/auth/logout', 'POST', {})); await refreshAccount(); closeModal(); toast('Đã đăng xuất.'); });
    if (b.id === 'help-btn' || b.id === 'contact-btn') showSupport();
    if (b.id === 'my-support-btn') action(b, mySupport);
  });
  document.addEventListener('submit', event => {
    const form = event.target;
    if (!['auth-form', 'profile-form', 'password-form', 'support-form'].includes(form.id)) return;
    event.preventDefault();
    action(form.querySelector('[type="submit"],button'), async () => {
      const data = formData(form);
      if (form.id === 'auth-form') {
        Object.assign(state, await api('/auth/' + form.dataset.mode, 'POST', data));
        await refreshAccount(); closeModal(); toast('Chào mừng bạn đến với Mây ♡');
      } else if (form.id === 'profile-form') {
        await api('/profile', 'PATCH', data); await refreshAccount(); showProfile(); toast('Đã lưu hồ sơ.');
      } else if (form.id === 'password-form') {
        Object.assign(state, await api('/auth/password', 'POST', data)); showProfile(); toast('Đã đổi mật khẩu. Các phiên khác đã đăng xuất.');
      } else {
        const result = await api('/support', 'POST', data); closeModal(); toast(result.message);
      }
    });
  });
}
