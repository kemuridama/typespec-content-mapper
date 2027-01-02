namespace Shop;
model Pet { x: Admin.Pet; y: Admin.Audit.Log; }
namespace Admin {
  model Pet { outer: Shop.Pet; self: Admin.Pet; }
  namespace Audit { model Log { pet: Pet; outer: Shop.Pet; } }
}
namespace A.B { model C {} }
namespace OnlyOps { op ping(): void; }
