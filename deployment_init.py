"""Initialize the persistent database, optionally provisioning the first developer."""
import os
from production_app import engine_for, create_schema, bootstrap_developer

def main():
    url=os.environ.get('DATABASE_URL','')
    if not url: raise RuntimeError('DATABASE_URL is required.')
    engine=engine_for(url)
    create_schema(engine)
    result=bootstrap_developer(engine,os.environ.get('BOOTSTRAP_DEVELOPER_USERNAME',''),
                               os.environ.get('BOOTSTRAP_DEVELOPER_PASSWORD',''))
    print('Database ready; developer provisioning:',result,flush=True)
    engine.dispose()

if __name__=='__main__': main()
