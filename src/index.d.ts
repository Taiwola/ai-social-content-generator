declare global {
 interface IService<T, TFilter = unknown> {
        create(data: unknown): Promise<T>;
        find(filter: TFilter): Promise<[T[], number]>;
        findById(id: string): Promise<T | null>;
        findOne(filter: TFilter): Promise<T | null>;
        exists(filter: TFilter): Promise<boolean>;
        update(id: string, data: unknown): Promise<T | null>;
        remove(filter: TFilter): Promise<number>;
    }
}


export {};