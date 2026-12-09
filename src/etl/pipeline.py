import argparse, json, logging, tempfile, os, shutil
from pathlib import Path
import pandas as pd
from .extract import read_identity, transaction_chunks
from .transform import merge_identity, normalize
from .validate import validate_keys, validate_target
from .load import write_part

ROOT = Path(__file__).resolve().parents[2]
LOG = logging.getLogger(__name__)

def run(config):
    raw = ROOT / config['raw_dir']; output = ROOT / config['output_dir']
    report = ROOT / config['report_dir']; report.mkdir(parents=True, exist_ok=True)
    output.parent.mkdir(parents=True, exist_ok=True)
    headers = {s: list(pd.read_csv(raw / f'{s}_transaction.csv', nrows=0).columns) for s in ('train','test')}
    if set(headers['train']) - {'isFraud'} != set(headers['test']):
        raise ValueError('Transaction schemas differ')
    # IEEE-CIS known categorical fields; remaining anonymized numeric fields retain float64 precision.
    categorical = {'ProductCD','card4','card6','P_emaildomain','R_emaildomain','DeviceType','DeviceInfo', *(f'M{i}' for i in range(1,10)), *(f'id_{i:02d}' for i in range(12,39))}
    # id_12 through id_38 include mixed categorical codes; preserve them as strings.
    categorical -= {f"id_{i:02d}" for i in (13,14,17,18,19,20,21,22,24,25,26,32)}
    stats = {}; identity_schema = None
    with tempfile.TemporaryDirectory(dir=output.parent, prefix='.etl-') as temp:
        stage = Path(temp) / 'dataset'; stage.mkdir()
        for split in ('train','test'):
            identity = read_identity(raw / f'{split}_identity.csv'); validate_keys(identity)
            if len(identity) != config['expected_identity_rows'][split]: raise ValueError('Unexpected identity row count')
            if identity_schema is None: identity_schema = set(identity.columns)
            elif identity_schema != set(identity.columns): raise ValueError('Identity schemas differ')
            numeric = (set(headers[split]) | set(identity.columns)) - categorical
            seen = set(); matched = 0; fraud = 0; count = 0
            directory = stage / split; directory.mkdir()
            for i, tx in enumerate(transaction_chunks(raw / f'{split}_transaction.csv', config['chunk_size'])):
                validate_keys(tx); validate_target(tx, split)
                ids = set(tx.TransactionID)
                if seen.intersection(ids): raise ValueError('Duplicate ID across chunks')
                seen.update(ids)
                df = normalize(merge_identity(tx, identity), numeric)
                write_part(df, directory, i)
                count += len(df); matched += int(df.has_identity.sum())
                if split == 'train': fraud += int(df.isFraud.sum())
                LOG.info('%s: %s rows processed', split, count)
            if count != config['expected_rows'][split]: raise ValueError('Unexpected transaction row count')
            if matched != len(identity): raise ValueError('Orphan identity records')
            stats[split] = {'rows':count,'identity_matches':matched,'identity_missing':count-matched,'fraud_count':fraud if split=='train' else None}
        (stage / 'manifest.json').write_text(json.dumps(stats, indent=2), encoding='utf-8')
        backup = Path(temp) / 'previous'
        if output.exists(): os.replace(output, backup)
        try: os.replace(stage, output)
        except Exception:
            if backup.exists(): os.replace(backup, output)
            raise
    (report / 'etl_summary.json').write_text(json.dumps(stats, indent=2), encoding='utf-8')
    return stats

def main():
    parser = argparse.ArgumentParser(); parser.add_argument('--config', type=Path, default=ROOT/'configs/etl_config.json'); args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(message)s')
    try: print(json.dumps(run(json.loads(args.config.read_text(encoding='utf-8'))), indent=2))
    except Exception: LOG.exception('ETL failed'); raise

if __name__ == '__main__': main()
