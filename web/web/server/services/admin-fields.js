import { text, integer, boolean, dateValue, Problem } from '../common.js';

export const fields = {
  categories: [['name', 'Tên danh mục', 'text'], ['sub', 'Mô tả ngắn', 'text'], ['bg', 'Màu nền', 'color']],
  brands: [['name', 'Tên thương hiệu', 'text']], skin_types: [['name', 'Loại da', 'text']],
  suppliers: [['name', 'Nhà cung cấp', 'text'], ['phone', 'Điện thoại', 'text'], ['email', 'Email', 'text'], ['address', 'Địa chỉ', 'text']],
  warehouses: [['name', 'Tên kho', 'text'], ['address', 'Địa chỉ', 'text']],
  products: [['name', 'Tên sản phẩm', 'text'], ['category', 'Danh mục', 'categories'], ['brand', 'Thương hiệu', 'brands-name'],
    ['skin_type', 'Loại da', 'skin_types'], ['price', 'Giá bán (đ)', 'number'], ['old', 'Giá niêm yết (đ)', 'number'],
    ['size', 'Dung tích / quy cách', 'text'], ['desc', 'Mô tả', 'textarea'], ['use', 'Hướng dẫn sử dụng', 'textarea'],
    ['images', 'URL ảnh HTTPS (mỗi dòng một ảnh)', 'images'], ['color', 'Màu bao bì', 'color'], ['bg', 'Màu nền', 'color'],
    ['badge', 'Nhãn sản phẩm', 'text'], ['featured', 'Sản phẩm nổi bật', 'bool'], ['gift_only', 'Chỉ dùng làm quà tặng', 'bool']],
  promotions: [['code', 'Mã ưu đãi', 'text'], ['name', 'Tên chương trình', 'text'], ['percent', 'Giảm (%)', 'percent'],
    ['cap', 'Giảm tối đa (đ)', 'number'], ['minimum', 'Đơn tối thiểu (đ)', 'number'], ['limit', 'Tổng lượt sử dụng', 'positive'],
    ['start', 'Ngày bắt đầu', 'date'], ['end', 'Ngày kết thúc', 'date']],
  content: [['name', 'Tiêu đề', 'text'], ['kind', 'Loại: banner hoặc article', 'text'], ['body', 'Nội dung', 'textarea'], ['image', 'URL ảnh HTTPS', 'url']]
};

export async function validateEntity(store, resource, data) {
  const values = {};
  for (const [key, label, kind] of fields[resource]) {
    if (['number', 'percent', 'positive'].includes(kind)) values[key] = integer(data, key, kind === 'positive' ? 1 : 0, kind === 'percent' ? 100 : 1e9);
    else if (kind === 'bool') values[key] = boolean(data, key);
    else if (kind === 'date') values[key] = dateValue(data, key, true);
    else if (kind === 'images') {
      values[key] = text(data, key, 0, 5000).split(/\r?\n/).map(line => line.trim()).filter(Boolean);
      if (values[key].length > 8 || values[key].some(url => !url.startsWith('https://'))) throw new Problem('Tối đa 8 ảnh với URL HTTPS.');
    } else {
      values[key] = text(data, key, ['name', 'code', 'category', 'brand', 'kind'].includes(key) ? 1 : 0, kind === 'textarea' ? 5000 : 1000);
      if (kind === 'color' && !/^#[a-f0-9]{6}$/i.test(values[key])) throw new Problem(`${label}: cần mã màu #RRGGBB.`);
      if (kind === 'url' && values[key] && !values[key].startsWith('https://')) throw new Problem('Ảnh cần URL HTTPS.');
    }
  }
  if (resource === 'products') {
    for (const [collection, key, field] of [['categories', 'category', '_id'], ['brands', 'brand', 'name'], ['skin_types', 'skin_type', '_id']]) {
      if (!await store.c(collection).findOne({ [field]: values[key], active: true })) throw new Problem('Danh mục, thương hiệu hoặc loại da không hợp lệ.');
    }
    if (!values.gift_only && values.price < 1) throw new Problem('Sản phẩm bán phải có giá lớn hơn 0.');
  }
  if (resource === 'promotions') {
    values.code = values.code.toUpperCase();
    if (!/^[A-Z0-9_-]{3,40}$/.test(values.code) || values.code === 'SINHNHAT') throw new Problem('Mã gồm 3–40 chữ, số, gạch nối; SINHNHAT là mã dành riêng.');
    if (values.end < values.start) throw new Problem('Ngày kết thúc phải từ ngày bắt đầu trở đi.');
  }
  if (resource === 'content' && !['banner', 'article'].includes(values.kind)) throw new Problem('Loại nội dung phải là banner hoặc article.');
  values.active = boolean({ active: true, ...data }, 'active');
  return values;
}

export async function checkArchive(store, resource, doc, session) {
  const key = { categories: 'category', brands: 'brand', skin_types: 'skin_type' }[resource];
  if (key && await store.c('products').findOne({ [key]: resource === 'brands' ? doc.name : doc._id, active: true }, { session })) throw new Problem('Đang có sản phẩm sử dụng. Chuyển sản phẩm sang nhóm khác trước.');
  if (resource === 'warehouses' && await store.c('inventory').findOne({ warehouse_id: doc._id, quantity: { $gt: 0 } }, { session })) throw new Problem('Kho còn hàng, không thể ngừng sử dụng.');
}
