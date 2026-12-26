import json

OPT_SERIALIZE_NUMPY = 1
OPT_INDENT_2 = 2
OPT_SORT_KEYS = 4

class _NumpyEncoder(json.JSONEncoder):
    def default(self, obj):
        if hasattr(obj, 'tolist'):
            return obj.tolist()
        if hasattr(obj, 'item'):
            return obj.item()
        return super().default(obj)

def dumps(obj, default=None, option=0):
    if default is not None:
        return json.dumps(obj, default=default).encode('utf-8')
    return json.dumps(obj, cls=_NumpyEncoder).encode('utf-8')

def loads(obj):
    if isinstance(obj, (bytes, bytearray)):
        obj = obj.decode('utf-8')
    return json.loads(obj)

JSONDecodeError = json.JSONDecodeError
