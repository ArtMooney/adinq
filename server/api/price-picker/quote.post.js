import { pickerQuote } from "~~/server/utils/price-picker/quote";
export default defineEventHandler(
  async (event) => (await pickerQuote(event, { compare: true })).quote,
);
