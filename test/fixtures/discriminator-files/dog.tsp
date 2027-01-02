import "./pet.tsp";
namespace Dogs {
  model Dog extends Pets.Pet { kind: "dog"; }
  namespace Inner { model Pet { all: Pets.Pet; } }
}
