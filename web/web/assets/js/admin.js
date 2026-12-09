import { $, api, state, escapeHtml as e, money, dateTime, status, labels, openModal, closeModal, toast, action, formData, formError, field, empty, refreshCatalog } from './core.js';
import { icon } from './icons.js';

const names = { dashboard: 'Tổng quan', orders: 'Đơn hàng', products: 'Sản phẩm', customers: 'Khách hàng', staff: 'Nhân viên', categories: 'Danh mục', brands: 'Thương hiệu', skin_types: 'Loại da', suppliers: 'Nhà cung cấp', purchases: 'Nhập hàng', warehouses: 'Kho hàng', inventory: 'Tồn kho & hạn dùng', movements: 'Lịch sử kho', promotions: 'Mã khuyến mãi', reviews: 'Đánh giá', returns: 'Đổi trả', support: 'Hỗ trợ khách hàng', content: 'Banner & bài viết', reports: 'Báo cáo', settings: 'Cấu hình cửa hàng' };
const staffTabs = ['dashboard', 'orders', 'products', 'suppliers', 'purchases', 'inventory', 'movements', 'reviews', 'returns', 'support'];
const isAccountTab = () => ['customers', 'staff'].includes(ui.tab);
const ui = { tab: 'dashboard', page: 1, query: '', rows: [], fields: {}, total: 0, refs: {} };
let renderId = 0;
const admin = () => state.user?.role === 'admin';

async function allRows(resource) {
  let page = 1, items = [], total;
  do { const result = await api(`/admin/entities/${resource}?page=${page++}`); items.push(...result.items); total = result.total; } while (items.length < total && page <= 200);
  return items;
}

async function reference(resource) {
  if (!ui.refs[resource]) ui.refs[resource] = await allRows(resource);
  return ui.refs[resource];
}

export async function showAdmin(tab = 'dashboard') {
  if (!['admin', 'staff'].includes(state.user?.role)) throw new Error('Vui lòng đăng nhập bằng tài khoản quản trị hoặc nhân viên.');
  ui.fields = (await api('/admin/meta')).fields;
  $('#storefront').hidden = true;
  $('#admin-panel').hidden = false;
  $('#admin-nav').innerHTML = Object.entries(names).filter(([key]) => admin() || staffTabs.includes(key)).map(([key, name]) => `<button data-admin-tab="${key}">${e(name)}</button>`).join('');
  ui.tab = tab; ui.page = 1; ui.query = ''; ui.refs = {};
  await renderAdmin();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

export function leaveAdmin() { $('#storefront').hidden = false; $('#admin-panel').hidden = true; }

function cell(value) { return `<td>${value}</td>`; }
function table(headers, rows) {
  return `<div class="table-wrap"><table><thead><tr>${headers.map(h => `<th scope="col">${e(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}

export async function renderAdmin() {
  const sequence = ++renderId;
  $('#admin-title').textContent = names[ui.tab];
  document.querySelectorAll('[data-admin-tab]').forEach(b => { b.classList.toggle('active', b.dataset.adminTab === ui.tab); b.setAttribute('aria-current', b.dataset.adminTab === ui.tab ? 'page' : 'false'); });
  $('#admin-body').innerHTML = '<p role="status" class="loading-state">Đang tải dữ liệu…</p>';
  if (ui.tab === 'dashboard') return dashboard(sequence);
  if (ui.tab === 'settings') return settingsForm(sequence);
  if (ui.tab === 'reports') return reportsForm(sequence);
  let result;
  try {
    result = await api(`/admin/entities/${ui.tab}?page=${ui.page}&q=${encodeURIComponent(ui.query)}`);
  } catch (err) {
    if (isAccountTab() && err.status === 404) {
      const all = await api(`/admin/entities/accounts?page=1&q=${encodeURIComponent(ui.query)}`);
      const items = all.items.filter(r => ui.tab === 'customers' ? r.role === 'customer' : r.role !== 'customer');
      result = { items, total: items.length, page: 1 };
    } else {
      $('#admin-body').innerHTML = empty(err.message);
      throw err;
    }
  }
  if (sequence !== renderId) return;
  ui.rows = result.items; ui.total = result.total;
  const canCreate = (admin() && (ui.fields[ui.tab] || isAccountTab())) || ui.tab === 'purchases';
  $('#admin-body').innerHTML = `<div class="admin-toolbar"><form id="admin-search" class="search"><label class="sr-only" for="admin-query">Tìm kiếm ${e(names[ui.tab])}</label><input id="admin-query" name="q" type="search" value="${e(ui.query)}" placeholder="Tìm theo tên, mã hoặc email…" maxlength="100" autocomplete="off"><button aria-label="Tìm kiếm">${icon('search')}</button></form>
    ${canCreate ? `<button id="admin-create" class="primary">+ ${ui.tab === 'purchases' ? 'Tạo phiếu nhập' : 'Thêm mới'}</button>` : ''}</div>
    <p class="muted">${ui.total} bản ghi · Trang ${ui.page}</p>${ui.rows.length ? entityTable() : empty('Chưa có dữ liệu phù hợp.')}
    <div class="pagination"><button class="secondary" data-admin-page="-1" ${ui.page <= 1 ? 'disabled' : ''}>${icon('arrow-left')} Trước</button><button class="secondary" data-admin-page="1" ${ui.page * 50 >= ui.total ? 'disabled' : ''}>Tiếp ${icon('arrow-right')}</button></div>`;
}

function entityTable() {
  const headings = {
    orders: ['Mã đơn / ngày', 'Người nhận', 'Tổng tiền', 'Trạng thái', ''],
    products: ['Sản phẩm', 'Thương hiệu', 'Giá', 'Tồn bán được', ''],
    customers: ['Khách hàng', 'Email / Điện thoại', 'Ngày sinh', 'Trạng thái', ''],
    staff: ['Nhân viên / Quản trị', 'Email / Điện thoại', 'Vai trò', 'Trạng thái', ''],
    inventory: ['Sản phẩm / lô', 'Kho', 'Số lượng', 'Hạn dùng', ''],
    movements: ['Thời điểm', 'Sản phẩm / lô', 'Thay đổi', 'Tham chiếu', ''],
    purchases: ['Phiếu nhập', 'Nhà cung cấp', 'Tổng tiền', 'Ngày nhập', ''],
    promotions: ['Mã / chương trình', 'Mức giảm', 'Thời gian', 'Đã dùng', ''],
    reviews: ['Khách hàng', 'Sản phẩm', 'Đánh giá', 'Trạng thái', ''],
    returns: ['Mã đơn', 'Loại yêu cầu', 'Lý do', 'Trạng thái', ''],
    support: ['Khách hàng', 'Email', 'Nội dung', 'Trạng thái', '']
  }[ui.tab] || ['Tên', 'Thông tin', 'Trạng thái', ''];
  headings[headings.length - 1] = 'Thao tác';
  const canEdit = admin() && (ui.fields[ui.tab] || isAccountTab());
  return table(headings, ui.rows.map(row => {
    let columns;
    switch (ui.tab) {
      case 'orders': columns = [e(row.id) + `<small>${dateTime(row.created_at)}</small>`, e(row.customer.name), money(row.total), status(row.status) + status(row.payment.status)]; break;
      case 'products': columns = [e(row.name) + (row.active ? '' : '<small>Ngừng bán</small>'), e(row.brand), money(row.price), row.stock]; break;
      case 'customers': columns = [e(row.name), e(row.email) + (row.phone ? `<small>${e(row.phone)}</small>` : ''), e(row.birthday || 'Chưa cập nhật'), row.active ? 'Hoạt động' : 'Đã khóa']; break;
      case 'staff': columns = [e(row.name), e(row.email) + (row.phone ? `<small>${e(row.phone)}</small>` : ''), e(labels[row.role]), row.active ? 'Hoạt động' : 'Đã khóa']; break;
      case 'inventory': columns = [e(row.name || state.products.find(p => p.id === row.product_id)?.name || row.product_id) + `<small>Lô ${e(row.batch)}</small>`, e(row.warehouse_id), row.quantity, e(row.expiry)]; break;
      case 'movements': columns = [dateTime(row.created_at), e(row.product_id) + '<small>' + e(row.batch_id) + '</small>', (row.delta > 0 ? '+' : '') + row.delta, e(row.reference)]; break;
      case 'purchases': columns = [e(row.id), e(row.supplier_name), money(row.total), dateTime(row.created_at)]; break;
      case 'promotions': columns = [e(row.code) + '<small>' + e(row.name) + '</small>', row.percent + '% · tối đa ' + money(row.cap), e(row.start) + ' – ' + e(row.end), row.used + '/' + row.limit]; break;
      case 'reviews': columns = [e(row.name), e(state.products.find(p => p.id === row.product_id)?.name || row.product_id), '★'.repeat(row.rating) + '<small>' + e(row.comment) + '</small>', status(row.status)]; break;
      case 'returns': columns = [e(row.order_id), e(labels[row.kind]), e(row.reason), status(row.status)]; break;
      case 'support': columns = [e(row.name), e(row.email), e(row.message), status(row.status)]; break;
      default: columns = [e(row.name), e(row.sub || row.address || row.kind || ''), row.active ? 'Hiển thị' : 'Đã ẩn'];
    }
    return '<tr>' + columns.map(cell).join('') + cell(`<button class="table-action" data-admin-detail="${e(row.id)}" aria-label="${canEdit ? 'Chỉnh sửa' : 'Xem chi tiết'} ${e(row.name || row.id)}">${icon(canEdit ? 'edit' : 'eye')}<span>${canEdit ? 'Chỉnh sửa' : 'Chi tiết'}</span></button>`) + '</tr>';
  }));
}

async function dashboard(sequence) {
  const result = await api('/admin/dashboard'); if (sequence !== renderId) return;
  $('#admin-body').innerHTML = `<div class="metrics"><article><span>Đơn chờ xác nhận</span><strong>${result.pending_orders}</strong></article><article><span>Yêu cầu đổi trả</span><strong>${result.pending_returns}</strong></article><article><span>Khách hàng</span><strong>${result.customers}</strong></article></div>
    <h3>Sản phẩm sắp hết hàng</h3>${result.low_stock.length ? table(['Sản phẩm', 'Tồn có thể bán'], result.low_stock.map(p => `<tr>${cell(e(p.name))}${cell(p.stock)}</tr>`)) : empty('Các sản phẩm đang đủ hàng.')}
    <h3>Lô sắp hết hạn / đã hết hạn</h3>${result.expiring.length ? table(['Sản phẩm / lô', 'Số lượng', 'Hạn dùng'], result.expiring.map(p => `<tr>${cell(e(state.products.find(x => x.id === p.product_id)?.name || p.product_id) + ' · ' + e(p.batch))}${cell(p.quantity)}${cell(e(p.expiry))}</tr>`)) : empty('Chưa có lô cần cảnh báo.')}`;
}

async function entityForm(row = {}) {
  if (isAccountTab()) return accountForm(row);
  if (ui.tab === 'purchases') return purchaseForm();
  const fields = [];
  for (const [key, label, kind] of ui.fields[ui.tab]) {
    const value = row[key] ?? (kind === 'color' ? '#eacbd7' : ['number', 'positive', 'percent'].includes(kind) ? 0 : '');
    if (kind === 'bool') fields.push(`<label class="checkbox"><input name="${key}" type="checkbox" ${value ? 'checked' : ''}>${e(label)}</label>`);
    else if (kind === 'textarea' || kind === 'images') fields.push(`<label>${e(label)}<textarea name="${key}" rows="3" maxlength="5000">${e(Array.isArray(value) ? value.join('\n') : value)}</textarea></label>`);
    else if (['categories', 'brands-name', 'skin_types'].includes(kind)) {
      const options = (await reference(kind.replace('-name', ''))).filter(r => r.active);
      fields.push(`<label>${e(label)}<select name="${key}" required>${options.map(o => { const id = kind.endsWith('-name') ? o.name : o.id; return `<option value="${e(id)}" ${id === value ? 'selected' : ''}>${e(o.name)}</option>`; }).join('')}</select></label>`);
    } else fields.push(field(key, label, value, ['number', 'positive', 'percent'].includes(kind) ? 'number' : kind === 'url' ? 'url' : kind === 'date' ? 'date' : kind === 'color' ? 'color' : 'text',
      `${['name', 'code', 'kind'].includes(key) || ['date', 'number', 'positive', 'percent'].includes(kind) ? 'required' : ''} ${['number', 'positive', 'percent'].includes(kind) ? `min="${kind === 'positive' ? 1 : 0}" step="1" ${kind === 'percent' ? 'max="100"' : ''}` : ''}`));
  }
  openModal(`<h2>${row.id ? 'Chỉnh sửa' : 'Thêm'} ${e(names[ui.tab].toLowerCase())}</h2><form id="entity-form" data-id="${e(row.id || '')}" class="checkout-form"><div class="form-columns">${fields.join('')}</div>
    <label class="checkbox"><input type="checkbox" name="active" ${row.active !== false ? 'checked' : ''}>Đang hoạt động / hiển thị</label>${formError}<button class="primary">Lưu thay đổi</button>
    ${row.id && ui.tab === 'suppliers' ? `<button type="button" class="secondary" data-supplier-history="${e(row.id)}">Xem lịch sử nhập hàng</button>` : ''}
    ${row.id ? `<button type="button" class="danger-link" data-archive="${e(row.id)}">Xóa mục này</button>` : ''}</form>`);
}

function accountForm(row = {}) {
  const isStaffView = ui.tab === 'staff';
  const currentRole = row.role || (isStaffView ? 'staff' : 'customer');
  const roles = isStaffView ? ['staff', 'admin', 'customer'] : ['customer', 'staff', 'admin'];
  openModal(`<h2>${row.id ? 'Chỉnh sửa' : 'Thêm'} ${isStaffView ? 'nhân viên' : 'khách hàng'}</h2><form id="admin-account-form" data-id="${e(row.id || '')}" class="checkout-form"><div class="form-columns">
    ${field('name', 'Họ tên', row.name, 'text', 'required minlength="2" maxlength="80"')}${field('email', 'Email', row.email, 'email', 'required')}
    ${field('phone', 'Điện thoại', row.phone)}${field('birthday', 'Ngày sinh', row.birthday, 'date')}${field('address', 'Địa chỉ', row.address)}
    <label>Vai trò<select name="role">${roles.map(r => `<option value="${r}" ${currentRole === r ? 'selected' : ''}>${labels[r]}</option>`).join('')}</select></label>
    ${field('password', row.id ? 'Mật khẩu mới (để trống nếu giữ nguyên)' : 'Mật khẩu', '', 'password', `${row.id ? '' : 'required'} minlength="8" maxlength="128" autocomplete="new-password"`)}</div>
    <label class="checkbox"><input type="checkbox" name="active" ${row.active !== false ? 'checked' : ''}>Tài khoản hoạt động (bỏ chọn để khóa)</label>${formError}<button class="primary">Lưu ${isStaffView ? 'nhân viên' : 'khách hàng'}</button>
    ${row.id && currentRole === 'customer' ? `<button type="button" class="secondary" data-customer-history="${e(row.id)}">Xem lịch sử mua hàng</button>` : ''}</form>`);
}

const itemTable = items => table(['Sản phẩm', 'Số lượng', 'Đơn giá', 'Thành tiền'], items.map(i => `<tr>${cell(e(i.name) + (i.gift ? ' · Quà tặng' : ''))}${cell(i.quantity)}${cell(money(i.price ?? i.cost))}${cell(money((i.price ?? i.cost) * i.quantity))}</tr>`));

async function detail(row) {
  if ((ui.fields[ui.tab] || isAccountTab()) && admin()) return entityForm(row);
  if (ui.tab === 'orders') {
    const transitions = { pending: ['confirmed', 'cancelled'], confirmed: ['shipping', 'cancelled'], shipping: ['delivered'] }[row.status] || [];
    openModal(`<h2>Đơn ${e(row.id)}</h2><p>${status(row.status)} ${status(row.payment.status)}</p><p>${e(row.customer.name)} · ${e(row.customer.phone)}<br>${e(row.customer.address)}<br>${e(row.customer.note)}</p>${itemTable(row.items)}
      <p>Tạm tính ${money(row.subtotal)} · Giảm ${money(row.discount)} · Giao hàng ${money(row.shipping)}</p><h3>Tổng ${money(row.total)}</h3>
      ${transitions.length ? `<form id="order-status-form" data-id="${e(row.id)}" class="checkout-form"><label>Chuyển trạng thái<select name="status">${transitions.map(s => `<option value="${s}">${labels[s]}</option>`).join('')}</select></label>${formError}<button class="primary">Xác nhận cập nhật</button></form>` : ''}
      ${admin() && ['unpaid', 'refund_pending'].includes(row.payment.status) && !(row.payment.status === 'unpaid' && ['cancelled', 'returned'].includes(row.status)) ? `<form id="payment-form" data-id="${e(row.id)}" data-status="${row.payment.status === 'unpaid' ? 'paid' : 'refunded'}" class="checkout-form"><h3>${row.payment.status === 'unpaid' ? 'Xác nhận đã nhận tiền' : 'Xác nhận đã hoàn tiền'}</h3>${field('reference', 'Mã giao dịch / chứng từ xác nhận', '', 'text', 'required minlength="5" maxlength="200"')}${formError}<button class="secondary">Xác nhận thanh toán</button></form>` : ''}
      <h3>Lịch sử</h3><ol class="timeline">${row.history.map(h => `<li>${status(h.status)} ${dateTime(h.at)}</li>`).join('')}</ol>`, true);
  } else if (ui.tab === 'inventory') {
    openModal(`<h2>Điều chỉnh lô ${e(row.batch)}</h2><p>Hạn dùng: ${e(row.expiry)} · Giá nhập: ${money(row.cost)}</p><form id="inventory-form" data-id="${e(row.id)}" data-expected="${row.quantity}" class="checkout-form">
      ${field('quantity', 'Số lượng thực tế trong kho', row.quantity, 'number', 'required min="0" step="1" max="1000000"')}${field('reason', 'Lý do điều chỉnh', '', 'text', 'required minlength="5" maxlength="500"')}${formError}<button class="primary">Ghi nhận kiểm kho</button></form>`);
  } else if (ui.tab === 'purchases') openModal(`<h2>${e(row.id)}</h2><p>${e(row.supplier_name)} · ${dateTime(row.created_at)}</p>${itemTable(row.items)}<h3>Tổng nhập: ${money(row.total)}</h3>`, true);
  else if (ui.tab === 'reviews') openModal(`<h2>Kiểm duyệt đánh giá</h2><p>${e(row.name)} · ${'★'.repeat(row.rating)}</p><p>${e(row.comment)}</p><div class="detail-actions"><button class="primary" data-moderate="approved" data-id="${e(row.id)}">Duyệt hiển thị</button><button class="secondary" data-moderate="rejected" data-id="${e(row.id)}">Ẩn đánh giá</button></div>`);
  else if (ui.tab === 'support') openModal(`<h2>Hỗ trợ ${e(row.name)}</h2><p>${e(row.email)}</p><p>${e(row.message)}</p><form id="reply-form" data-id="${e(row.id)}" class="checkout-form"><label>Phản hồi<textarea name="response" rows="4" required minlength="5" maxlength="2000">${e(row.response)}</textarea></label>${formError}<button class="primary">Lưu phản hồi</button></form>`);
  else if (ui.tab === 'returns') {
    const transitions = { pending: ['approved', 'rejected'], approved: ['completed'] }[row.status] || [];
    openModal(`<h2>Đổi trả đơn ${e(row.order_id)}</h2><p>${e(labels[row.kind])} · ${status(row.status)}</p><p>${e(row.reason)}</p>
      ${transitions.length ? `<form id="return-process-form" data-id="${e(row.id)}" class="checkout-form"><label>Xử lý<select name="status">${transitions.map(s => `<option value="${s}">${labels[s]}</option>`).join('')}</select></label>
      <label>Phản hồi<textarea name="response" required minlength="5" maxlength="1000" rows="3">${e(row.response)}</textarea></label>
      ${row.status === 'approved' ? '<label class="checkbox"><input type="checkbox" name="restock">Đã kiểm tra: toàn bộ hàng và quà trả lại còn nguyên, đủ điều kiện nhập lại kho</label><p class="notice">Chỉ hoàn tất sau khi nhận hàng. Với đổi hàng, hệ thống trừ kho sản phẩm thay thế cùng loại. Với trả hàng, việc hoàn tiền cần được xác nhận riêng tại đơn hàng.</p>' : ''}
      ${formError}<button class="primary">Xác nhận xử lý</button></form>` : `<p>${e(row.response)}</p>`}`);
  } else if (ui.tab === 'products') openModal(`<h2>${e(row.name)}</h2><p>${e(row.desc)}</p><p>Giá ${money(row.price)} · Tồn ${row.stock}</p>`);
  else openModal(`<h2>${e(row.name || row.id)}</h2><p>${e(row.address || row.reference || '')}</p><p>${e(row.phone || '')}</p>`);
}

async function purchaseForm() {
  const [products, suppliers, warehouses] = await Promise.all(['products', 'suppliers', 'warehouses'].map(reference));
  const opts = rows => rows.filter(r => r.active).map(r => `<option value="${e(r.id)}">${e(r.name)}</option>`).join('');
  if (!suppliers.some(s => s.active)) throw new Error('Thêm nhà cung cấp trước khi tạo phiếu nhập.');
  openModal(`<h2>Nhập hàng vào kho</h2><form id="purchase-form" data-request="${crypto.randomUUID()}" class="checkout-form"><div class="form-columns"><label>Nhà cung cấp<select name="supplier_id" required>${opts(suppliers)}</select></label><label>Kho nhập<select name="warehouse_id" required>${opts(warehouses)}</select></label></div>
    <div id="purchase-lines"></div><button type="button" id="add-purchase-line" class="secondary">+ Thêm sản phẩm</button><p id="purchase-total" class="price" aria-live="polite"></p>${formError}<button class="primary">Xác nhận nhập hàng</button></form>`, true);
  addPurchaseLine(products);
}

function addPurchaseLine(products = ui.refs.products) {
  const wrapper = document.createElement('fieldset'); wrapper.className = 'purchase-line';
  wrapper.innerHTML = `<legend>Dòng nhập</legend><div class="form-columns"><label>Sản phẩm<select name="product_id" required>${products.filter(p => p.active).map(p => `<option value="${e(p.id)}">${e(p.name)}</option>`).join('')}</select></label>
    ${field('quantity', 'Số lượng', 1, 'number', 'required min="1" max="100000" step="1"')}${field('cost', 'Giá nhập / sản phẩm (đ)', 0, 'number', 'required min="0" step="1"')}
    ${field('batch', 'Mã lô', '', 'text', 'required maxlength="100"')}${field('expiry', 'Hạn sử dụng', '', 'date', 'required')}</div><button type="button" class="danger-link" data-remove-line>Xóa dòng</button>`;
  $('#purchase-lines').append(wrapper); purchaseTotal();
}
function purchaseTotal() {
  if (!$('#purchase-total')) return;
  const total = [...document.querySelectorAll('.purchase-line')].reduce((sum, line) => sum + Number($('[name="quantity"]', line).value) * Number($('[name="cost"]', line).value), 0);
  $('#purchase-total').textContent = 'Tổng tiền nhập: ' + money(total);
}

const settingLabels = { birthday_percent: 'Sinh nhật: giảm (%)', birthday_cap: 'Sinh nhật: giảm tối đa (đ)', gift_threshold: 'Đơn sau giảm từ (đ) được tặng quà', shipping_fee: 'Phí vận chuyển (đ)', free_shipping: 'Miễn phí vận chuyển từ (đ)', low_stock: 'Cảnh báo tồn kho từ số lượng', expiry_days: 'Cảnh báo trước hạn dùng (ngày)', return_days: 'Thời hạn đổi trả (ngày)', phone: 'Điện thoại cửa hàng', email: 'Email cửa hàng', address: 'Địa chỉ cửa hàng', bank_details: 'Ngân hàng / số tài khoản / chủ tài khoản', birthday_enabled: 'Bật ưu đãi sinh nhật', gift_enabled: 'Bật quà tặng theo đơn', cod_enabled: 'Cho phép COD', bank_enabled: 'Cho phép chuyển khoản' };

async function settingsForm(sequence) {
  const [result, products] = await Promise.all([api('/admin/settings'), reference('products')]);
  if (sequence !== renderId) return;
  const s = result.item;
  $('#admin-body').innerHTML = `<p class="notice">Ưu đãi sinh nhật áp dụng trong tháng sinh nhật, một lần/năm. Ngưỡng quà tính sau giảm giá, chưa gồm phí giao hàng. Đơn đã tạo giữ nguyên giá và chính sách tại thời điểm đặt.</p>
    <form id="settings-form" class="checkout-form"><div class="form-columns">${Object.entries(settingLabels).map(([key, label]) => typeof s[key] === 'boolean' ? `<label class="checkbox"><input type="checkbox" name="${key}" ${s[key] ? 'checked' : ''}>${label}</label>` : field(key, label, s[key], typeof s[key] === 'number' ? 'number' : 'text', typeof s[key] === 'number' ? 'required min="0" step="1"' : '')).join('')}
    <label>Sản phẩm tặng kèm<select name="gift_product_id">${products.filter(p => p.active).map(p => `<option value="${e(p.id)}" ${p.id === s.gift_product_id ? 'selected' : ''}>${e(p.name)}</option>`).join('')}</select></label></div>${formError}<button class="primary">Lưu cấu hình</button></form>`;
}

async function reportsForm(sequence) {
  if (sequence !== renderId) return;
  const end = new Date().toLocaleDateString('en-CA');
  $('#admin-body').innerHTML = `<p class="notice">Doanh thu tính trên đơn đã giao và đã xác nhận thanh toán, theo ngày giao tại Việt Nam. Lợi nhuận gộp = tiền hàng sau giảm − giá vốn xuất kho (gồm quà); chưa trừ chi phí vận hành, thuế và giao hàng.</p>
    <form id="reports-form" class="report-filters">${field('start', 'Từ ngày', end.slice(0, 8) + '01', 'date', 'required')}${field('end', 'Đến ngày', end, 'date', 'required')}
      <label>Nhóm theo<select name="period"><option value="day">Ngày</option><option value="month">Tháng</option><option value="year">Năm</option></select></label><button class="primary">Xem báo cáo</button>${formError}</form><div id="report-result"></div>`;
  await showReport(formData($('#reports-form')));
}

async function showReport(data) {
  const result = await api('/admin/reports?' + new URLSearchParams(data));
  $('#report-result').innerHTML = `<div class="metrics"><article><span>Doanh thu</span><strong>${money(result.totals.revenue)}</strong></article><article><span>Lợi nhuận gộp</span><strong>${money(result.totals.profit)}</strong></article><article><span>Đơn / khách mua</span><strong>${result.totals.orders} / ${result.customers}</strong></article></div>
    ${result.periods.length ? table(['Kỳ', 'Đơn', 'Doanh thu', 'Giá vốn', 'Lợi nhuận gộp'], result.periods.map(p => `<tr>${[e(p.period), p.orders, money(p.revenue), money(p.cost), money(p.profit)].map(cell).join('')}</tr>`)) : empty('Chưa có đơn đủ điều kiện trong khoảng này.')}
    <h3>Sản phẩm bán chạy</h3>${result.best_sellers.length ? table(['Sản phẩm', 'Số lượng'], result.best_sellers.map(p => `<tr>${cell(e(p.name))}${cell(p.quantity)}</tr>`)) : empty('Chưa có dữ liệu bán hàng.')}`;
}

async function complete(message = 'Đã lưu thay đổi.') {
  closeModal(); ui.refs = {}; await refreshCatalog(); await renderAdmin(); toast(message);
}

export function bindAdmin() {
  document.addEventListener('click', event => {
    const b = event.target.closest('button'); if (!b) return;
    if (b.id === 'admin-btn') { location.hash = 'admin'; }
    if (b.id === 'back-store') { location.hash = 'products'; leaveAdmin(); }
    if (b.dataset.adminTab) action(b, async () => { ui.tab = b.dataset.adminTab; ui.query = ''; ui.page = 1; await renderAdmin(); });
    if (b.dataset.adminPage) action(b, async () => { ui.page += Number(b.dataset.adminPage); await renderAdmin(); });
    if (b.id === 'admin-create') action(b, () => entityForm());
    if (b.dataset.adminDetail) action(b, () => detail(ui.rows.find(r => r.id === b.dataset.adminDetail)));
    if (b.id === 'add-purchase-line') addPurchaseLine();
    if (b.hasAttribute('data-remove-line')) { b.closest('fieldset').remove(); purchaseTotal(); }
    if (b.dataset.moderate) action(b, async () => { await api(`/admin/reviews/${b.dataset.id}/moderate`, 'POST', { status: b.dataset.moderate }); await complete(); });
    if (b.dataset.archive) {
      openModal(`<h2>Xóa mục này?</h2><p>Mục này sẽ chuyển sang trạng thái không hoạt động. Lịch sử đơn hàng và phiếu nhập vẫn được giữ lại. Bạn có thể kích hoạt lại trong phần Chỉnh sửa.</p><div class="detail-actions"><button class="secondary" data-admin-detail="${e(b.dataset.archive)}">Quay lại</button><button class="primary" data-confirm-archive="${e(b.dataset.archive)}">Xác nhận xóa</button></div>`);
    }
    if (b.dataset.confirmArchive) action(b, async () => { await api(`/admin/entities/${ui.tab}/${b.dataset.confirmArchive}`, 'DELETE'); await complete('Đã xóa khỏi danh sách hoạt động. Lịch sử vẫn được giữ lại.'); });
    if (b.dataset.customerHistory) action(b, async () => {
      const { items } = await api(`/admin/accounts/${b.dataset.customerHistory}/orders`);
      openModal(`<h2>Lịch sử mua hàng</h2>${items.length ? table(['Mã đơn', 'Ngày đặt', 'Tổng tiền', 'Trạng thái'], items.map(o => `<tr>${[e(o.id), dateTime(o.created_at), money(o.total), status(o.status)].map(cell).join('')}</tr>`)) : empty('Khách chưa có đơn hàng.')}`, true);
    });
    if (b.dataset.supplierHistory) action(b, async () => {
      ui.tab = 'purchases'; ui.query = b.dataset.supplierHistory; ui.page = 1; closeModal(); await renderAdmin();
    });
  });
  document.addEventListener('input', event => { if (event.target.closest('#purchase-form')) purchaseTotal(); });
  document.addEventListener('submit', event => {
    const form = event.target;
    const ids = ['admin-search', 'entity-form', 'admin-account-form', 'settings-form', 'purchase-form', 'inventory-form', 'order-status-form', 'payment-form', 'reply-form', 'return-process-form', 'reports-form'];
    if (!ids.includes(form.id)) return;
    event.preventDefault();
    action(form.querySelector('button:not([type="button"])'), async () => {
      const data = formData(form), id = form.dataset.id;
      form.querySelectorAll('input[type="checkbox"]').forEach(input => data[input.name] = input.checked);
      if (form.id === 'admin-search') { ui.query = data.q; ui.page = 1; await renderAdmin(); return; }
      if (form.id === 'reports-form') { await showReport(data); return; }
      if (form.id === 'entity-form') await api(`/admin/entities/${ui.tab}${id ? '/' + id : ''}`, id ? 'PATCH' : 'POST', data);
      if (form.id === 'admin-account-form') await api('/admin/accounts' + (id ? '/' + id : ''), id ? 'PATCH' : 'POST', data);
      if (form.id === 'settings-form') await api('/admin/settings', 'PATCH', data);
      if (form.id === 'purchase-form') {
        data.items = [...form.querySelectorAll('.purchase-line')].map(line => Object.fromEntries([...line.querySelectorAll('input,select')].map(input => [input.name, input.value])));
        data.request_id = form.dataset.request;
        await api('/admin/purchases', 'POST', data);
      }
      if (form.id === 'inventory-form') await api(`/admin/inventory/${id}/adjust`, 'POST', { ...data, expected: Number(form.dataset.expected) });
      if (form.id === 'order-status-form') await api(`/admin/orders/${id}/status`, 'POST', data);
      if (form.id === 'payment-form') await api(`/admin/orders/${id}/payment`, 'POST', { ...data, status: form.dataset.status });
      if (form.id === 'reply-form') await api(`/admin/support/${id}/reply`, 'POST', data);
      if (form.id === 'return-process-form') await api(`/admin/returns/${id}/process`, 'POST', data);
      await complete();
    });
  });
}
