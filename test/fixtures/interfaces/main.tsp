import "./base.tsp";
op template<T>(value: T): void;
interface Template<T> { get(value: T): void; }
namespace Admin {
  model User { id: string; }
  /** All about users. */
  interface Users extends Base, Template<User> {
    /** Removes a user. */
    delete(id: string): void;
    `with-dash`(...Record<int32>): void;
    generic<T>(value: T): void;
  }
  op ping is template<User>;
}
