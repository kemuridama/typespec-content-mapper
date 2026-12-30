namespace Example;

model Timestamps {
  createdAt: utcDateTime;
  updatedAt?: utcDateTime;
}

model Page<T> {
  items: T[];
  nextToken?: string;
}
