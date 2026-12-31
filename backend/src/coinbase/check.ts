import { coinbaseGet } from "./rest";

type AccountsResponse = {
  accounts: Array<{
    currency: string;
    available_balance: { value: string; currency: string };
  }>;
};

const data = await coinbaseGet<AccountsResponse>("/api/v3/brokerage/accounts");
const nonZero = data.accounts.filter(
  (a) => Number(a.available_balance.value) > 0,
);

console.log("Connected to Coinbase! Non-zero balances:");
console.table(
  nonZero.map((a) => ({
    currency: a.currency,
    available: a.available_balance.value,
  })),
);
