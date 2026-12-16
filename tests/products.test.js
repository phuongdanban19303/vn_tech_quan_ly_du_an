import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRODUCT_CATEGORIES,
  createProduct,
  updateProduct,
  filterProducts
} from '../src/domain/products.js';
import { PARTNER_TYPES } from '../src/domain/partners-locations.js';
import { ERROR_CODES } from '../src/domain/errors.js';

const PARTNERS = [
  { id: 'sup-1', code: 'BAOSON', name: 'Công ty Bảo Sơn', type: PARTNER_TYPES.SUPPLIER, active: true },
  { id: 'con-1', code: 'VNT', name: 'VN Tech', type: PARTNER_TYPES.CONTRACTOR, active: true }
];

test('T3: Tạo sản phẩm hợp lệ, chống trùng SKU và kiểm tra giá & nhóm hàng', () => {
  assert.equal(Object.keys(PRODUCT_CATEGORIES).length, 9);

  const tv = createProduct(
    {
      id: 'prd-1',
      sku: 'ua65u8500h',
      name: 'Tivi 65 inch',
      category: 'TV',
      brand: 'Samsung',
      manufacturerId: 'sup-1',
      origin: 'Việt Nam',
      unit: 'Chiếc',
      unitPriceVat: 23552000
    },
    [],
    PARTNERS
  );
  assert.equal(tv.sku, 'UA65U8500H');

  assert.throws(
    () =>
      createProduct(
        { sku: 'UA65U8500H', name: 'Trùng mã', category: 'TV', unit: 'Chiếc', unitPriceVat: 1000 },
        [tv],
        PARTNERS
      ),
    (err) => err.code === ERROR_CODES.DUPLICATE_CODE
  );

  assert.throws(
    () =>
      createProduct(
        { sku: 'SP-AM', name: 'Giá âm', category: 'TV', unit: 'Chiếc', unitPriceVat: -5 },
        [tv],
        PARTNERS
      ),
    (err) => err.code === ERROR_CODES.INVALID_INPUT
  );

  assert.throws(
    () =>
      createProduct(
        { sku: 'SP-SAI-NCC', name: 'Sai NCC', category: 'TV', unit: 'Chiếc', unitPriceVat: 1000, manufacturerId: 'con-1' },
        [tv],
        PARTNERS
      ),
    (err) => err.code === ERROR_CODES.PARTNER_TYPE_MISMATCH
  );
});

test('T3: Cập nhật và lọc sản phẩm theo nhóm hàng, từ khóa và hãng SX', () => {
  const p1 = createProduct(
    { id: 'prd-1', sku: 'UA65', name: 'Tivi 65 inch', category: 'TV', unit: 'Chiếc', unitPriceVat: 23552000 },
    [],
    PARTNERS
  );
  const p2 = createProduct(
    { id: 'prd-2', sku: 'BTEBS01', name: 'Bàn cho trẻ', category: 'G-B', manufacturerId: 'sup-1', unit: 'Chiếc', unitPriceVat: 416200 },
    [p1],
    PARTNERS
  );

  const updated = updateProduct('prd-2', { note: 'Chốt màu để đặt' }, [p1, p2], PARTNERS);
  assert.equal(updated.note, 'Chốt màu để đặt');

  assert.equal(filterProducts([p1, updated], { category: 'G-B' }).length, 1);
  assert.equal(filterProducts([p1, updated], { keyword: 'tivi' }).length, 1);
  assert.equal(filterProducts([p1, updated], { manufacturerId: 'sup-1' }).length, 1);
});
