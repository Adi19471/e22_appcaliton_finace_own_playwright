import type { RowDataPacket } from 'mysql2/promise';
import type { CustomerPayload } from '../types/api.types';
import type { DbClient } from './DbClient';

export interface CustomerRow extends RowDataPacket {
  id: number;
  name: string;
  mobile: string;
  email: string | null;
  address: string | null;
  created_at: Date;
  updated_at: Date;
}

/** SQL for the `customers` table, kept in one place so tests read like plain English. */
export class CustomerRepository {
  constructor(private readonly db: DbClient) {}

  async findById(id: number): Promise<CustomerRow | undefined> {
    const rows = await this.db.query<CustomerRow>('SELECT * FROM customers WHERE id = ?', [id]);
    return rows[0];
  }

  async findByMobile(mobile: string): Promise<CustomerRow | undefined> {
    const rows = await this.db.query<CustomerRow>('SELECT * FROM customers WHERE mobile = ?', [mobile]);
    return rows[0];
  }

  /** Inserts a customer directly (bypassing the API) and returns its new id. */
  async insert(customer: CustomerPayload): Promise<number> {
    const result = await this.db.execute(
      'INSERT INTO customers (name, mobile, email, address) VALUES (?, ?, ?, ?)',
      [customer.name, customer.mobile, customer.email ?? null, customer.address ?? null],
    );
    return result.insertId;
  }

  /** Moves created_at and updated_at into the past so a later change is easy to detect. */
  async backdate(id: number, date: Date): Promise<void> {
    await this.db.execute('UPDATE customers SET created_at = ?, updated_at = ? WHERE id = ?', [date, date, id]);
  }

  /** Deletes every customer whose email matches a SQL LIKE pattern; returns how many were removed. */
  async deleteByEmailLike(pattern: string): Promise<number> {
    const result = await this.db.execute('DELETE FROM customers WHERE email LIKE ?', [pattern]);
    return result.affectedRows;
  }

  async deleteByMobiles(mobiles: string[]): Promise<number> {
    if (mobiles.length === 0) return 0;
    const result = await this.db.execute('DELETE FROM customers WHERE mobile IN (?)', [mobiles]);
    return result.affectedRows;
  }
}
