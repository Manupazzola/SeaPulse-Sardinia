"""
Test dei download (senza rete): nuovi tentativi, corse ICON-EU, parti del mare mancanti.

Uso:  cd pipeline && python -m unittest -v test_pipeline
"""

import http.client
import io
import unittest
import urllib.error
from datetime import datetime, timezone
from types import SimpleNamespace as NS
from unittest import mock

import numpy as np

import marine
import weather


def http_error(code):
    return urllib.error.HTTPError("http://x", code, "err", {}, io.BytesIO())


class Response(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False


class GetRetry(unittest.TestCase):
    def run_get(self, answers, **kw):
        with mock.patch("urllib.request.urlopen", side_effect=answers) as opened, mock.patch("time.sleep") as slept:
            try:
                result = weather.get("http://x", **kw)
            except Exception as e:  # noqa: BLE001
                result = e
        return result, opened.call_count, [c.args[0] for c in slept.call_args_list]

    def test_riprova_con_attese_crescenti(self):
        result, calls, waits = self.run_get([http_error(503), urllib.error.URLError("rete"), Response(b"ok")])
        self.assertEqual((result, calls, waits), (b"ok", 3, [2, 4]))

    def test_risposta_tagliata_a_meta(self):
        result, calls, _ = self.run_get([http.client.IncompleteRead(b"o"), Response(b"ok")])
        self.assertEqual((result, calls), (b"ok", 2))

    def test_404_non_si_riprova(self):
        result, calls, _ = self.run_get([http_error(404)])
        self.assertEqual((result.code, calls), (404, 1))

    def test_dopo_i_tentativi_l_errore_risale(self):
        result, calls, _ = self.run_get([http_error(503)] * 3, attempts=3)
        self.assertEqual((result.code, calls), (503, 3))

    def test_fonte_caduta_non_ferma_le_altre(self):
        def broken():
            raise http_error(503)
        run, data, error = weather.attempt("ICON-EU", broken, weather.ICONEU_VARS)
        self.assertIsNone(run)
        self.assertEqual(data["u"], {})
        self.assertIn("503", error)


class EcmwfMirrors(unittest.TestCase):
    def test_passa_alla_copia_dopo(self):
        with mock.patch.object(weather, "get", side_effect=[http_error(503), b"ok"]), mock.patch("time.sleep"):
            self.assertEqual(weather.get_ecmwf("x"), b"ok")

    def test_se_cadono_tutte_l_errore_le_nomina(self):
        with mock.patch.object(weather, "get", side_effect=http_error(503)), self.assertRaises(RuntimeError) as e:
            weather.get_ecmwf("x")
        for host in ("storage.googleapis.com", "amazonaws.com", "data.ecmwf.int"):
            self.assertIn(host, str(e.exception))


class IconEuRun(unittest.TestCase):
    def latest(self, runs, incomplete=()):
        # pagine come quelle vere del DWD: i due punti dell'ora sono codificati (%3A)
        def get(url, deadline=None):
            if url.endswith("/r/"):
                names = ["../"] + [f"{r.replace(':', '%3A')}/" for r in runs]
            elif any(f"{var}/r/{run}/" in url for run, var in incomplete):
                names = ["PT000H00M.grib2"]
            else:
                names = ["PT000H00M.grib2", "PT120H00M.grib2"]
            return "".join(f'<a href="{n}">{n}</a>' for n in names).encode()
        with mock.patch.object(weather, "get", get):
            return weather.latest_iconeu_run()

    def test_prende_l_ultima_corsa_lunga(self):
        self.assertEqual(self.latest(["2026-12-30T00:00", "2026-12-30T06:00", "2026-12-30T09:00"]), "2026123006")

    def test_salta_la_corsa_ancora_in_pubblicazione(self):
        runs = ["2026-12-30T00:00", "2026-12-30T06:00"]
        self.assertEqual(self.latest(runs, incomplete=[("2026-12-30T06:00", "V_10M")]), "2026123000")

    def test_nessuna_corsa(self):
        with self.assertRaises(RuntimeError):
            self.latest([])

    def test_percorso_dwd(self):
        run = datetime(2026, 12, 30, 6)
        self.assertEqual(
            weather.iconeu_dir("U_10M", run) + weather.iconeu_file(3),
            "https://opendata.dwd.de/weather/nwp/v1/m/icon-eu/p/U_10M/r/2026-12-30T06:00/s/PT003H00M.grib2",
        )


class IconGrid(unittest.TestCase):
    """Celle finte ogni ~5,5 km con un campo lineare in latitudine e longitudine."""

    def setUp(self):
        lat, lng = (a.ravel() for a in np.meshgrid(np.arange(39, 41.01, 0.05), np.arange(8, 10.01, 0.07)))
        self.values = lat * 10 + lng
        points = [{"lat": 40.013, "lng": 8.52}, {"lat": lat[100], "lng": lng[100]}, {"lat": 45.0, "lng": 9.0}]
        self.sampler, self.exact = weather.IconSampler(lat, lng, "g1", points), self.values[100]

    def test_valore_tra_le_celle_e_fuori_dominio(self):
        between, on_cell, outside = self.sampler.sample(self.values)
        self.assertAlmostEqual(between, 40.013 * 10 + 8.52, delta=0.3)
        self.assertAlmostEqual(on_cell, self.exact, delta=0.01)
        self.assertTrue(np.isnan(outside))

    def test_codice_meteo_dalla_cella_piu_vicina(self):
        self.assertIn(self.sampler.sample(self.values, nearest=True)[0], self.values)

    def test_griglia_diversa_si_ferma(self):
        with mock.patch("eccodes.codes_get", return_value="g2"), self.assertRaises(RuntimeError):
            self.sampler.check_grid(None)


class MarineParts(unittest.TestCase):
    def test_copernicus_tre_tentativi(self):
        fn, waits = mock.Mock(side_effect=[OSError("rete"), OSError("rete"), "dati"]), []
        self.assertEqual(marine.with_retry("onde", fn, sleep=waits.append), "dati")
        self.assertEqual(waits, [10, 30])
        fn = mock.Mock(side_effect=OSError("rete"))
        with self.assertRaises(OSError):
            marine.with_retry("onde", fn, sleep=waits.append)
        self.assertEqual(fn.call_count, 3)

    def test_parte_facoltativa_segnata(self):
        failed = {}
        self.assertIsNone(marine.optional("temperatura", mock.Mock(side_effect=OSError("giù")), failed))
        self.assertIn("temperatura", failed)

    def test_avviso_di_ritiro(self):
        part = NS(retired_date="2027-01-12T13:00:00.000Z")
        catalogue = NS(products=[NS(datasets=[NS(dataset_id="d", versions=[NS(label="1", parts=[part])])])])
        notices = lambda day: marine.retirement_notices(
            datetime(2026, 12, day, tzinfo=timezone.utc), [("d", "1", [])], lambda **_: catalogue)
        self.assertEqual(notices(20), [])
        self.assertIn("12/01/2027", notices(30)[0])

    def test_nessun_dataset_in_ritiro_noto(self):
        self.assertNotIn("phy-tem_", marine.TEMPERATURE[0])


if __name__ == "__main__":
    unittest.main()
