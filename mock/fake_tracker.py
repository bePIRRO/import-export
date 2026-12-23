"""Finto tracker per la modalita' mock: stampa lo stesso formato di tracker.py (stima e avanzamento) e NON scrive file."""
import sys
import time

total = 12
print("10 gruppi, 12 richieste (2 in parallelo)...", flush=True)
print(f"Stima richieste: {total} (fino a {total} se ogni ricerca Yahoo ha una pagina 2)", flush=True)
for i in range(1, total + 1):
    time.sleep(0.7)
    print(f"  ...{i}", flush=True)
print("Fatto in 9s. Coerenti: 27 | da verificare: 7 | scartati: 0 (dati finti: nessun file scritto)", flush=True)
sys.exit(0)
