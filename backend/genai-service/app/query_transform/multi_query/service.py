class MultiQueryService:
    @staticmethod
    def deduplicate(original,queries,maximum):
        seen=set();out=[]
        for value in [original,*queries]:
            value=" ".join(value.split());key=value.casefold()
            if value and key not in seen:seen.add(key);out.append(value)
        return out[:maximum]
