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

    def test_partial_receipt_is_not_published_as_a_complete_basket(self):
        with sqlite3.connect(":memory:") as db:
            db.execute("ATTACH DATABASE ':memory:' AS silver")
            db.create_function("ARRAY_CONTAINS", 2, lambda text, flag: flag in (text or "").split(","))
            db.execute("""CREATE TABLE ff_typed_pos(
              business_date TEXT, store_id TEXT, transaction_id TEXT, line_id TEXT, reject_reason TEXT)""")
            db.execute("""CREATE TABLE ff_reconciled_pos(
              business_date TEXT, store_id TEXT, transaction_id TEXT, variant_count INT)""")
            db.executemany("INSERT INTO ff_reconciled_pos VALUES ('2026-12-18', ?, ?, ?)",[
                ("S1","partial",2),("S1","partial",1),("S1","complete",1),("S2","partial",1)])
            db.executemany("INSERT INTO ff_typed_pos VALUES ('2026-12-18', 'S1', ?, NULL, ?)",[
                ("malformed","MISSING_LINE_ID")])
            script=(ROOT / "sql/01_bronze_to_silver.sql").read_text()
            gate=script.split("-- BEGIN PORTABLE INCOMPLETE RECEIPT GATE")[1].split(
                "-- END PORTABLE INCOMPLETE RECEIPT GATE")[0].replace("CREATE OR REPLACE TEMP VIEW","CREATE TEMP VIEW")
            db.execute(gate)
            self.assertEqual(db.execute("SELECT store_id, transaction_id FROM ff_incomplete_receipts ORDER BY 1,2").fetchall(),
                             [("S1","malformed"),("S1","partial")])
            db.execute("""CREATE TABLE silver.pos_transactions(
              business_date TEXT,store_id TEXT,transaction_id TEXT,revenue INT,dq_flags TEXT)""")
            db.execute("""INSERT INTO silver.pos_transactions
              SELECT p.business_date,p.store_id,p.transaction_id,500,
                CASE WHEN g.transaction_id IS NULL THEN '' ELSE 'INCOMPLETE_RECEIPT' END
              FROM ff_reconciled_pos p LEFT JOIN ff_incomplete_receipts g
               ON p.business_date=g.business_date AND p.store_id=g.store_id AND p.transaction_id=g.transaction_id
              WHERE variant_count=1""")
            view=script[script.index("CREATE OR REPLACE VIEW silver.receipt_totals"):].replace(
                "CREATE OR REPLACE VIEW","CREATE VIEW")
            db.execute(view)
            self.assertEqual(db.execute("SELECT SUM(revenue) FROM silver.pos_transactions").fetchone(),(1500,))
            self.assertEqual(db.execute("SELECT store_id,transaction_id,receipt_revenue FROM silver.receipt_totals ORDER BY 1,2").fetchall(),
                [("S1","complete",500),("S2","partial",500)])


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
