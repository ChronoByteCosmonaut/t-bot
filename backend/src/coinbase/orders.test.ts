import { expect, test } from "bun:test";
import {
  buildMarketOrderBody,
  OrderRejectedError,
  parseCreateResponse,
  parseOrder,
} from "./order-format";

test("buy is a market IOC order sized in quote EUR", () => {
  const body = buildMarketOrderBody({
    side: "buy",
    clientOrderId: "c1",
    productId: "BTC-EUR",
    quoteSize: "15.00",
  });
  expect(body).toEqual({
    client_order_id: "c1",
    product_id: "BTC-EUR",
    side: "BUY",
    order_configuration: { market_market_ioc: { quote_size: "15.00" } },
  });
});

test("sell is a market IOC order sized in base BTC", () => {
  const body = buildMarketOrderBody({
    side: "sell",
    clientOrderId: "c2",
    productId: "BTC-EUR",
    baseSize: "0.00031000",
  });
  expect(body.side).toBe("SELL");
  expect(body.order_configuration).toEqual({
    market_market_ioc: { base_size: "0.00031000" },
  });
});

test("successful create returns the order id", () => {
  expect(
    parseCreateResponse({ success: true, success_response: { order_id: "abc" } }),
  ).toBe("abc");
});

test("rejected create throws OrderRejectedError with the reason", () => {
  expect(() =>
    parseCreateResponse({
      success: false,
      error_response: { error: "INSUFFICIENT_FUND", message: "not enough EUR" },
    }),
  ).toThrow(OrderRejectedError);
});

test("parseOrder maps a filled order", () => {
  expect(
    parseOrder({
      order: {
        status: "FILLED",
        filled_size: "0.00031",
        average_filled_price: "48100.5",
        total_fees: "0.0747",
        filled_value: "14.91",
      },
    }),
  ).toEqual({
    status: "FILLED",
    filledSize: "0.00031",
    averagePrice: "48100.5",
    totalFees: "0.0747",
    filledValue: "14.91",
  });
});
