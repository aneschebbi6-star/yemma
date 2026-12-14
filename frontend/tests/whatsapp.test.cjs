const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../lib/whatsapp.ts'), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
const moduleExports = {};
new Function('exports', 'require', js.outputText)(moduleExports, () => ({}));

const { buildOrderWhatsAppMessage, buildOrderWhatsAppUrl } = moduleExports;

const order = {
  orderNumber: 'YEM-20261213-AB12',
  customerName: '  Amina Ben Salem  ',
  customerPhone: '  21612345678  ',
  zoneName: 'La Marsa',
  deliveryAddress: '12 rue des Orangers',
  desiredDate: '2026-12-15T11:30:00+01:00',
  notes: 'Sans coriandre',
  items: [
    { productName: 'Tajine poulet', variantName: '1 personne', quantity: 2 },
  ],
};

test('WhatsApp order message is a professional confirmation request, not an invoice', () => {
  const message = buildOrderWhatsAppMessage(order);

  assert.match(message, /Bonjour l’équipe YEMMA/);
  assert.match(message, /Référence de commande : YEM-20261213-AB12/);
  assert.match(message, /Client : Amina Ben Salem/);
  assert.match(message, /Téléphone : 21612345678/);
  assert.match(message, /2 × Tajine poulet \(1 personne\)/);
  assert.match(message, /Zone de livraison : La Marsa/);
  assert.match(message, /12 rue des Orangers/);
  assert.match(message, /Précisions pour la préparation : Sans coriandre/);
  assert.match(message, /confirmer la disponibilité ainsi que l’horaire de livraison/);
  assert.doesNotMatch(message, /TND|Sous-total|Prix unitaire|Total :/);
});

test('WhatsApp order URL contains the readable prefilled message', () => {
  const url = new URL(buildOrderWhatsAppUrl(order));

  assert.equal(url.host, 'wa.me');
  assert.equal(url.searchParams.get('text'), buildOrderWhatsAppMessage(order));
});

test('a delivery calendar date does not display an invented time', () => {
  const message = buildOrderWhatsAppMessage({ ...order, desiredDate: '2026-12-16' });
  assert.match(message, /Date souhaitée :/);
  assert.doesNotMatch(message, /Date et heure souhaitées :/);
});
