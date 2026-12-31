"""Provider discovery and admission. No network, database or process setup here."""
from typing import Protocol

from app.registry import require
from workers.scheduler import plan


class Provider(Protocol):
    local_only: bool
    def models(self, name: str | None) -> list[dict]: ...
    def admit(self, model: dict, worker: dict, engine: str, task: str, params: dict) -> tuple[dict, int]: ...


class RegisteredModels:
    local_only = False

    def __init__(self, lookup, catalog, reserve):
        self.lookup = lookup
        self.catalog = catalog
        self.reserve = reserve

    def models(self, name):
        if name is None:
            return self.catalog()
        model = self.lookup(name)
        return [model] if model else []

    def admit(self, model, worker, engine, task, params):
        require(engine != 'magnitude', 'Magnitude manages its own catalog')
        return plan(model, worker['engines'].get(engine), task, params, worker, self.reserve)


class MagnitudeChat:
    local_only = True

    def __init__(self, catalog, client):
        self.catalog = catalog
        self.client = client

    def models(self, name):
        if name is not None and not name.startswith('magnitude:'):
            return []
        catalog = self.catalog()
        if name is None:
            return list(catalog.values())
        return [catalog[name]] if name in catalog else []

    def advertise(self, worker, enabled, models):
        worker['engines'] = {**worker['engines'], 'magnitude': dict(
            self.client.engine, healthy=enabled and not self.client.error)}
        worker['available'].extend(m['sha256'] for m in models)

    def admit(self, model, worker, engine, task, params):
        require(worker['endpoint'] == 'local' and engine == 'magnitude', 'Magnitude is local only')
        require(task == 'language', 'Magnitude supports chat only')
        require(isinstance(params, dict) and params.keys() <= {'max_tokens'}, 'Unknown Magnitude parameter')
        lo, hi, default = self.client.engine['tasks']['language']['max_tokens']
        limit = params.get('max_tokens', default)
        require(type(limit) is int and lo <= limit <= hi, 'Invalid token limit')
        return dict(max_tokens=limit), 0  # Placement is managed by Magnitude.


class Router:
    def __init__(self, providers: list[Provider], local_id):
        self.providers = providers
        self.local_id = local_id

    def select(self, request, workers, queue=False):
        prompt = request.get('prompt')
        require(isinstance(prompt, str) and prompt.strip() and len(prompt.encode()) <= 3000
                and '\0' not in prompt, 'Prompt must be 1–3000 bytes')
        name = request.get('model')
        require('model' not in request or isinstance(name, str) and name, 'Invalid model')
        target = request.get('worker', 'auto')
        if name is None and target == 'auto':
            target = self.local_id
        task = request['task']
        errors = []
        found = False
        for provider in self.providers:
            catalog = provider.models(name)
            candidates = None
            for model in catalog:
                found = True
                if task not in model['tasks']:
                    continue
                require(request.get('digest', model['sha256']) == model['sha256'], 'Model changed since submission')
                if candidates is None:
                    candidates = workers(provider, catalog, target == self.local_id or provider.local_only)
                for worker in candidates:
                    if target not in ('auto', worker['id']):
                        continue
                    if not worker['healthy']:
                        errors.append('Worker offline')
                        continue
                    if model['sha256'] not in worker['available']:
                        errors.append('Download and activate on worker')
                        continue
                    if worker['endpoint'] != 'local' and not worker['concurrency']:
                        errors.append('Worker busy')
                        continue
                    for engine in model['engines']:
                        if request.get('engine', 'auto') not in ('auto', engine):
                            continue
                        capacity = worker
                        if queue and (worker['job'] or worker['loaded']):
                            capacity = dict(worker, free=worker['total'])
                        try:
                            params, need = provider.admit(model, capacity, engine, task, request.get('params', {}))
                        except ValueError as exc:
                            errors.append(str(exc))
                            continue
                        return worker, engine, model, params, need
        require(found or name is None, 'Unknown model')
        raise ValueError('; '.join(dict.fromkeys(errors)) or 'No compatible worker or engine')
