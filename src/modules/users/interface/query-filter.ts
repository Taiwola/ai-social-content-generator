export interface IUserQuery {
  page?: number;
  limit?: number;
  search?: string;
  orderBy?: 'asc' | 'desc';
  sortBy?: 'createdAt' | 'firstName' | 'lastName' | 'email';
}