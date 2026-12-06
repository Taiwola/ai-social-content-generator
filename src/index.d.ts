declare global {
    interface IService<T> {
        create(data: unknown, manager?: EntityManager): Promise<T>
        find(data: unknown): Promise<[T[], number]>
        findById(id: string): Promise<T>
        findOne(filter: FindOptionsWhere<T>): Promise<T>
        exists(filter: FindOptionsWhere<T>): Promise<boolean>
        update(entity: T, data: unknown, manager?: EntityManager): Promise<T>
        remove(filter: FindOptionsWhere<T>): Promise<number>
    }
}


