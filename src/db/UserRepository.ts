import type { RowDataPacket } from 'mysql2/promise';
import type { DbClient } from './DbClient';

export interface UserRow extends RowDataPacket {
  id: number;
  username: string;
  password_hash: string;
  role: string;
  created_at: Date;
}

/** SQL for the `users` table. */
export class UserRepository {
  constructor(private readonly db: DbClient) {}

  async findByUsername(username: string): Promise<UserRow | undefined> {
    const rows = await this.db.query<UserRow>('SELECT * FROM users WHERE username = ?', [username]);
    return rows[0];
  }
}
