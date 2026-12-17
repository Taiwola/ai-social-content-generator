import { AsyncLocalStorage } from 'node:async_hooks';

export interface AuthContext {
  userId: string;
  email: string;
}

export const authContext = new AsyncLocalStorage<AuthContext>();