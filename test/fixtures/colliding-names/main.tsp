import "./other.tsp";
model `a-b` { x: string; }
model a_b { y: `a-b`; }
model `a b` { z: a_b; }
namespace `n-1` { model `c-d` { x: string; } }
namespace n_1 { model c_d { x: string; } }
namespace `n-1` { model c_d { x: `c-d`; } }
