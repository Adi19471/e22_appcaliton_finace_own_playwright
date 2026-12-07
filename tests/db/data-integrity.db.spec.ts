import { Tag } from '../../src/config/tags';
import { expect, test } from '../../src/fixtures';

const FIVE_MINUTES = 5 * 60 * 1000;

test.describe('Database: data integrity', { tag: Tag.REGRESSION }, () => {
  test('Telugu text and emoji are stored and returned unchanged (utf8mb4)', async ({ customersApi, customerRepo, testData }) => {
    const payload = testData.newCustomer({ name: 'రవి కుమార్ 🚀 PW', address: 'తిరుపతి, ఆంధ్రప్రదేశ్' });

    const created = await customersApi.createOrThrow(payload);

    expect(created).toMatchObject(payload);
    expect(await customerRepo.findById(created.id)).toMatchObject(payload);
  });

  test('created_at and updated_at are filled in by the database', async ({ customersApi, customerRepo, testData }) => {
    const created = await customersApi.createOrThrow(testData.newCustomer());

    const row = (await customerRepo.findById(created.id))!;

    expect(Math.abs(row.created_at.getTime() - Date.now())).toBeLessThan(FIVE_MINUTES);
    expect(row.updated_at.getTime()).toBeGreaterThanOrEqual(row.created_at.getTime());
  });

  test('an update refreshes updated_at but keeps created_at', async ({ customersApi, customerRepo, testData }) => {
    const created = await customersApi.createOrThrow(testData.newCustomer());
    const past = new Date('2020-01-01T00:00:00Z');
    await customerRepo.backdate(created.id, past);

    await customersApi.update(created.id, testData.newCustomer());
    const row = (await customerRepo.findById(created.id))!;

    expect(row.created_at).toEqual(past);
    expect(row.updated_at.getTime()).toBeGreaterThan(past.getTime());
  });

  test('a rejected duplicate leaves the original row unchanged', async ({ customersApi, customerRepo, testData }) => {
    const original = await customersApi.createOrThrow(testData.newCustomer());

    const response = await customersApi.create(testData.newCustomer({ mobile: original.mobile, name: 'PW Intruder' }));

    expect(response.status()).toBe(409);
    expect(await customerRepo.findByMobile(original.mobile)).toMatchObject({ id: original.id, name: original.name });
  });

  test('a request that fails validation writes nothing', async ({ customersApi, customerRepo, testData }) => {
    const invalid = testData.newCustomer({ email: 'not-an-email' });

    const response = await customersApi.create(invalid);

    expect(response.status()).toBe(422);
    expect(await customerRepo.findByMobile(invalid.mobile)).toBeUndefined();
  });

  test('deleting one customer does not touch another', async ({ customersApi, customerRepo, testData }) => {
    const toDelete = await customersApi.createOrThrow(testData.newCustomer());
    const toKeep = await customersApi.createOrThrow(testData.newCustomer());

    await customersApi.delete(toDelete.id);

    expect(await customerRepo.findById(toDelete.id)).toBeUndefined();
    expect(await customerRepo.findById(toKeep.id)).toMatchObject({ name: toKeep.name, mobile: toKeep.mobile });
  });
});
