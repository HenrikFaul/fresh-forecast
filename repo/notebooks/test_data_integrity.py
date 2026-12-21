"""Portable regression gates: stdlib SQLite and existing notebook dependencies.
Run from project root: python -m unittest discover -s repo/notebooks -p test_data_integrity.py
Spark/Delta DDL, jobs and production assets are not exercised.
"""
import contextlib
import io
from pathlib import Path
import runpy
import sqlite3
import unittest

import numpy as np
import pandas as pd


ROOT = Path(__file__).resolve().parents[1]


class ReceiptIntegrity(unittest.TestCase):
    def test_exact_replay_dedupes_at_receipt_line_grain(self):
        with sqlite3.connect(":memory:") as db:
            db.execute("""CREATE TABLE ff_typed_pos (
                business_date TEXT, store_id TEXT, transaction_id TEXT, line_id TEXT,
                product_id TEXT, event_ts TEXT, quantity INT, unit_price INT,
                promo_flag INT, ingested_at TEXT, reject_reason TEXT)""")
            db.executemany("INSERT INTO ff_typed_pos VALUES (?, ?, ?, ?, ?, ?, 1, ?, 0, ?, ?)", [
                ("2026-12-18", "S1", receipt, line, sku, "08:00", price, arrival, reject)
                for receipt, line, sku, price, arrival, reject in [
                    ("R1", "1", "bread", 700, "09:00", None),
                    ("R1", "2", "milk", 450, "09:00", None),
                    ("R1", "3", "bread", 700, "09:00", None),
                    ("R2", "1", "milk", 500, "09:00", None),
                    ("R1", "2", "milk", 450, "09:30", None),
                    ("R3", "1", "milk", 500, "09:00", None),
                    ("R3", "1", "milk", 600, "09:30", None),
                    ("R4", None, "milk", 500, "09:00", "MISSING_LINE_ID"),
                ]])
            query = (ROOT / "sql/01_bronze_to_silver.sql").read_text().split(
                "-- BEGIN PORTABLE RECEIPT LINE RECONCILIATION")[1].split(
                "-- END PORTABLE RECEIPT LINE RECONCILIATION")[0].replace(
                "CREATE OR REPLACE TEMP VIEW", "CREATE TEMP VIEW")
            db.execute(query)
            row = db.execute("""SELECT SUM(quantity*unit_price),COUNT(DISTINCT transaction_id),
                COUNT(*), SUM(variant_arrivals-1) FROM ff_reconciled_pos
                WHERE variant_count=1""").fetchone()
            self.assertEqual(row, (2350, 2, 4, 1))
            mixed = db.execute("""SELECT transaction_id FROM ff_reconciled_pos
                WHERE variant_count=1 GROUP BY business_date,store_id,transaction_id
                HAVING COUNT(DISTINCT product_id)>1""").fetchall()
            self.assertEqual(mixed, [("R1",)])
            self.assertEqual(db.execute("""SELECT COUNT(*) FROM ff_reconciled_pos
                WHERE variant_count>1""").fetchone(), (2,))
            old = db.execute("""SELECT SUM(unit_price) FROM (
                SELECT *,ROW_NUMBER() OVER(PARTITION BY transaction_id ORDER BY ingested_at,line_id) AS rn
                FROM ff_typed_pos WHERE transaction_id IN ('R1','R2')
            ) WHERE rn=1""").fetchone()
            self.assertEqual(old, (1200,))


class InventoryIntegrity(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with contextlib.redirect_stdout(io.StringIO()):
            cls.nb = runpy.run_path(str(ROOT / "notebooks/fresh_forecast_analysis.py"))

    def test_future_intervention_preserves_earlier_stock_sales_labels_and_features(self):
        dates = pd.date_range("2026-01-05", periods=180)
        demand = np.full(180, 100)
        mutated = demand.copy()
        mutated[152:] = 200
        cover = np.full(180, 1.22)
        self.assertEqual((round(demand.mean()*1.22), round(mutated.mean()*1.22)), (122, 141))
        runs = [self.nb["simulate_inventory"](d, 100, cover) for d in (demand, mutated)]
        for original, changed in zip(*runs):
            np.testing.assert_array_equal(original[:152], changed[:152])
        self.assertTrue(np.all(runs[1][2][152:] == 1))

        def engineered(outcome):
            stock, units, _ = outcome
            return self.nb["stockout_features"](pd.DataFrame({
                "date": dates, "product": "SKU", "stock_units": stock, "units_sold": units,
            }))

        baseline, intervention = map(engineered, runs)
        pd.testing.assert_series_equal(baseline["stock_cover"].iloc[:153],
                                       intervention["stock_cover"].iloc[:153])
        self.assertEqual(intervention["sales_lag7_mean"].iloc[153], (600 + 122) / 7)
        self.assertNotEqual(intervention["sales_lag7_mean"].iloc[153], (600 + 200) / 7)


if __name__ == "__main__":
    unittest.main()
