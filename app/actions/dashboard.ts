"use server";

import prisma from '@/lib/prisma';

type ActionResponse<T> = {
  success: boolean;
  data: T | null;
  error: string | null;
};

// Historical Valuation Timeline
export async function getHistoricalValuations(userId: string): Promise<ActionResponse<any>> {
  try {
    const valuations = await prisma.dailyValuation.findMany({
      where: { userId },
      orderBy: { date: 'asc' },
    });

    // Convert Decimals to native Numbers for frontend chart
    const serializedData = valuations.map((v) => ({
      ...v,
      cashBalanceUSD: Number(v.cashBalanceUSD),
      marketValueUSD: Number(v.marketValueUSD),
      totalEquityUSD: Number(v.totalEquityUSD),
      totalEquityIDR: Number(v.totalEquityIDR),
      exchangeRate: Number(v.exchangeRate),
      // Formatting the date to a simple string (YYYY-MM-DD) for Recharts X-Axis
      date: v.date.toISOString().split('T')[0]
    }));

    return { success: true, data: serializedData, error: null };
  } catch (error) {
    console.error("Error fetching historical valuations:", error);
    return { success: false, data: null, error: "Failed to retrieve valuation history." };
  }
}

// 10 Most Recent Ledger Entries
export async function getRecentTransactions(userId: string): Promise<ActionResponse<any>> {
  try {
    const transactions = await prisma.transaction.findMany({
      where: { userId },
      orderBy: { date: 'desc' },
      take: 10,
      include: {
        asset: {
          select: { ticker: true, companyName: true }
        }
      }
    });

    // Serialization Fix
    const serializedData = transactions.map((t) => ({
      ...t,
      quantity: Number(t.quantity),
      executionPrice: Number(t.executionPrice),
      fee: Number(t.fee),
      date: t.date.toISOString(),
      createdAt: t.createdAt.toISOString()
    }));

    return { success: true, data: serializedData, error: null };
  } catch (error) {
    console.error("Error fetching recent transactions:", error);
    return { success: false, data: null, error: "Failed to retrieve transaction history." };
  }
}

// 5 Most Traded Stocks
export async function getTrendingStocks(): Promise<ActionResponse<any>> {
  try {
    // Aggregate transactions by assetId to find the highest volume
    const topTraded = await prisma.transaction.groupBy({
      by: ['assetId'],
      where: {
        assetId: { not: null }, // Exclude DEPOSIT/WITHDRAW fiat movements
      },
      _count: {
        assetId: true,
      },
      orderBy: {
        _count: {
          assetId: 'desc',
        },
      },
      take: 5,
    });

    // Extract asset IDs from the result
    const assetIds = topTraded.map(t => t.assetId as string);

    // Fetch asset details (Tickers and Names)
    const assets = await prisma.asset.findMany({
      where: { id: { in: assetIds } },
    });

    // Merge the aggregation count with the asset details
    const trendingData = topTraded.map(trade => {
      const assetDetails = assets.find(a => a.id === trade.assetId);
      return {
        ticker: assetDetails?.ticker || "Unknown",
        companyName: assetDetails?.companyName || "Unknown",
        tradeCount: trade._count.assetId
      };
    });

    return { success: true, data: trendingData, error: null };
  } catch (error) {
    console.error("Error calculating trending stocks:", error);
    return { success: false, data: null, error: "Failed to calculate trending assets." };
  }
}