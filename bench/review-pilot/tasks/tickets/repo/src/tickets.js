export const PRICES = Object.freeze({ child: 500, adult: 1000, senior: 700 });
export const MEMBER_DISCOUNT_CENTS = 200;

export function ticketPriceCents(age, options = {}) {
  if (typeof age !== "number" || !Number.isInteger(age)) {
    throw new TypeError("age must be an integer");
  }
  if (age < 0 || age > 150) {
    throw new RangeError("age must be from 0 to 150");
  }
  let price;
  if (age < 12) {
    price = PRICES.child;
  } else if (age >= 65) {
    price = PRICES.senior;
  } else {
    price = PRICES.adult;
  }
  if (options.member === true) {
    price = Math.max(0, price - MEMBER_DISCOUNT_CENTS);
  }
  return price;
}
