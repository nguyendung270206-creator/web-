import { $, state, action, closeModal, openModal, toast, refreshAccount, refreshCatalog, money } from './assets/js/core.js';
import { bindAccount } from './assets/js/account.js';
import { bindCatalog, showProduct } from './assets/js/catalog.js';
import { bindCart } from './assets/js/cart.js';
import { bindAdmin, showAdmin, leaveAdmin } from './assets/js/admin.js';

async function route() {
  const hash = location.hash;
  if (hash.startsWith('#product/')) return showProduct(decodeURIComponent(hash.slice(9)));
  closeModal();
  if (hash === '#admin') return showAdmin();
  leaveAdmin();
}

function bindShell() {
  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.classList.contains('close-modal')) closeModal();
    if (button.id === 'retry-load') action(button, start);
    if (button.id === 'policy-btn') openModal(`<h2>Giao hàng & đổi trả</h2><p>Phí vận chuyển ${money(state.settings.shipping_fee)}, miễn phí cho đơn từ ${money(state.settings.free_shipping)} sau giảm giá.</p><p>Bạn có thể hủy đơn đang chờ xác nhận trong mục Đơn hàng. Gửi yêu cầu đổi/trả trong ${state.settings.return_days} ngày từ khi giao thành công; cửa hàng sẽ kiểm tra và phản hồi.</p><p>Ưu đãi sinh nhật dùng một lần/năm, không cấp lại khi hủy đơn. Quà tặng được giữ cùng sản phẩm khi đặt hàng thành công và áp dụng khi còn hàng.</p>`);
    if (button.id === 'care-btn') openModal('<h2>Một chút chăm sóc mỗi ngày ♡</h2><p>Khám phá sản phẩm theo loại da, đọc thành phần và hướng dẫn sử dụng trên từng sản phẩm. Bạn có thể gửi câu hỏi cho Mây qua mục Liên hệ & hỗ trợ.</p><button id="help-btn" class="primary">Nhắn cho Mây</button>');
  });
  $('#modal').addEventListener('cancel', event => { event.preventDefault(); closeModal(); });
  $('#modal').addEventListener('click', event => {
    if (event.target !== $('#modal')) return;
    const bounds = $('#modal').getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closeModal();
  });
  window.addEventListener('hashchange', () => action(null, route));
  document.addEventListener('account-updated', () => { if (!state.user && !$('#admin-panel').hidden) { leaveAdmin(); location.hash = 'products'; } });
  document.addEventListener('error', event => {
    if (event.target instanceof HTMLImageElement) { event.target.classList.add('image-unavailable'); event.target.alt = 'Ảnh sản phẩm đang cập nhật'; }
  }, true);
}

async function start() {
  $('#app-status').hidden = false;
  $('#app-status').innerHTML = '<span role="status">Mây đang chuẩn bị những món xinh…</span>';
  try {
    await refreshAccount(); await refreshCatalog();
    $('#app-status').hidden = true;
    await route();
  } catch (error) {
    $('#app-status').innerHTML = '<p>Chưa tải được cửa hàng. Kiểm tra backend và kết nối SQL Server 2022.</p><button id="retry-load" class="secondary">Thử lại</button>';
    toast(error.message);
  }
}

bindAccount(); bindCatalog(); bindCart(); bindAdmin(); bindShell(); start();
