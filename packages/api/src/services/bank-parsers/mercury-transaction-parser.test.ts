import { describe, expect, it } from "vitest";
import {
  parseMercuryTransactions,
  type MercuryTransaction,
} from "./mercury-transaction-parser";

function transaction(
  overrides: Partial<MercuryTransaction>,
): MercuryTransaction {
  return {
    id: "transaction-1",
    amount: -2000,
    createdAt: "2026-11-25T13:14:44.723922Z",
    status: "sent",
    kind: "externalTransfer",
    counterpartyName: "Personal Checking ••1234",
    counterpartyNickname: null,
    bankDescription: "Transfer from Mercury to another bank account",
    externalMemo: null,
    note: null,
    ...overrides,
  };
}

function parseOne(item: MercuryTransaction) {
  return parseMercuryTransactions([item]);
}

describe("parseMercuryTransactions", () => {
  it("parses an outgoing transfer", () => {
    expect(parseOne(transaction({}))).toEqual([
      {
        externalId: "transaction-1",
        amountCents: 200000,
        type: "expense",
        description: "Sent money to Personal Checking ••1234",
        info: "Sent money to Personal Checking ••1234; Transfer from Mercury to another bank account",
        createdAt: new Date("2026-11-25T13:14:44.723Z"),
      },
    ]);
  });

  it("parses an incoming wire with its memo", () => {
    const [entry] = parseOne(
      transaction({
        amount: 2730,
        kind: "incomingDomesticWire",
        counterpartyName: "ACME LLC",
        bankDescription: null,
        externalMemo: "Invoice 42",
      }),
    );
    expect(entry).toMatchObject({
      amountCents: 273000,
      type: "income",
      description: "Received money from ACME LLC",
      info: "Received money from ACME LLC; Invoice 42",
    });
  });

  it("treats a payout of another kind as a received transfer", () => {
    const [entry] = parseOne(
      transaction({
        amount: 94.6,
        kind: "other",
        counterpartyName: "PAYMENTS INC",
        bankDescription: "SHOP",
      }),
    );
    expect(entry).toMatchObject({
      amountCents: 9460,
      type: "income",
      description: "Received money from PAYMENTS INC",
      info: "Received money from PAYMENTS INC; SHOP",
    });
  });

  it("names a card payment after the merchant", () => {
    const [entry] = parseOne(
      transaction({
        amount: -12.5,
        kind: "debitCardTransaction",
        counterpartyName: "Corner Shop",
        bankDescription: "Corner Shop",
      }),
    );
    expect(entry).toMatchObject({
      amountCents: 1250,
      type: "expense",
      description: "Corner Shop",
      info: "Card transaction of 12.50 USD issued by Corner Shop",
    });
  });

  it("marks a card refund as income", () => {
    const [entry] = parseOne(
      transaction({
        amount: 1000.25,
        kind: "debitCardTransaction",
        counterpartyName: "Corner Shop",
        bankDescription: null,
      }),
    );
    expect(entry).toMatchObject({
      amountCents: 100025,
      type: "income",
      description: "Corner Shop",
      info: "Card transaction of -1,000.25 USD issued by Corner Shop",
    });
  });

  it("names credit card cashback like the Mercury app", () => {
    const [entry] = parseOne(
      transaction({
        amount: 0.38,
        kind: "other",
        counterpartyName: "Mercury IO Cashback",
        bankDescription: null,
      }),
    );
    expect(entry).toMatchObject({
      amountCents: 38,
      type: "income",
      description: "Mercury IO Cashback",
      info: "Mercury IO Cashback",
    });
  });

  it("prefers the counterparty nickname and adds the note", () => {
    const [entry] = parseOne(
      transaction({ counterpartyNickname: "Savings", note: "Rainy day" }),
    );
    expect(entry).toMatchObject({
      description: "Sent money to Savings",
      info: "Sent money to Savings; Transfer from Mercury to another bank account; Rainy day",
    });
  });

  it("describes a fee by its bank description", () => {
    const [entry] = parseOne(
      transaction({
        amount: -5,
        kind: "wireFee",
        counterpartyName: "Mercury",
        bankDescription: "Wire fee",
      }),
    );
    expect(entry).toMatchObject({
      amountCents: 500,
      type: "expense",
      description: "Wire fee",
      info: "Wire fee",
    });
  });

  it("skips transactions that haven't settled or have no amount", () => {
    expect(
      parseMercuryTransactions([
        transaction({ id: "pending", status: "pending" }),
        transaction({ id: "failed", status: "failed" }),
        transaction({ id: "cancelled", status: "cancelled" }),
        transaction({ id: "zero", amount: 0 }),
      ]),
    ).toEqual([]);
  });
});
