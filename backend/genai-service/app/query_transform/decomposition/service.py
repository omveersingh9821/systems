class DecompositionService:
    @staticmethod
    def bound(queries,maximum):
        seen=set();out=[]
        for value in queries:
            value=" ".join(value.split());key=value.casefold()
            if value and key not in seen:seen.add(key);out.append(value)
        return out[:maximum]
