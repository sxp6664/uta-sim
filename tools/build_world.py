"""Turn an OpenStreetMap Overpass JSON export of the UTA campus into one compact world file.

Usage: python3 tools/build_world.py raw/uta-osm.json data/world.json

Get the export with (one command, from a normal terminal):
  curl -A "uta-simulator/1.0" -o raw/uta-osm.json --data-urlencode 'data=[out:json][timeout:90];(way(32.7215,-97.1245,32.7395,-97.1045);relation["building"](32.7215,-97.1245,32.7395,-97.1045);node["natural"="tree"](32.7215,-97.1245,32.7395,-97.1045);node["amenity"](32.7215,-97.1245,32.7395,-97.1045););out body;>;out skel qt;' https://overpass-api.de/api/interpreter

Coordinates are projected to metres around the campus centre (x = east, z = south, so
north is -z, matching three.js with the camera looking north). Heights come from
building:levels where OSM has it, otherwise from the building type; see HEIGHT_BY_TYPE
and NAMED_LEVELS. Map data (c) OpenStreetMap contributors, ODbL.
"""
import json
import math
import sys

LAT0, LON0 = 32.7305, -97.1145
KX = math.cos(math.radians(LAT0)) * 111320.0
KZ = 110540.0
FLOOR = 3.6

# Floors for named buildings that OSM leaves without building:levels (estimates).
NAMED_LEVELS = {
    "University Hall": 4, "Ransom Hall": 3, "Preston Hall": 3, "College Hall": 3,
    "Hammond Hall": 3, "Business Building": 5, "Life Science Building": 4,
    "Engineering Lab Building": 3, "Nanotech Building": 2, "SEIR Building": 3,
    "Texas Hall": 4, "College Park Center": 6, "University Administration Building": 4,
    "Student and Administration Building": 3, "General Academic Classroom Building": 4,
    "CAPPA Building": 3, "Swift Center": 2, "Physical Education": 2, "Trinity Hall": 4,
    "Arbor Oaks": 2, "Meadow Run": 3, "Timber Brook": 3, "The Lofts": 4,
    "Maverick Parking Garage": 5, "West Campus Parking Garage": 5, "Center Point": 4,
    "Arlington City Hall": 4, "Park Place at Arlington": 3, "University Village": 2,
    "Aerodynamics Research Building": 2, "Wade Building": 2, "Studio Arts Center": 2,
    "Thermal Energy Plant": 3, "UTA Bookstore": 2, "The Commons": 3,
}

HEIGHT_BY_TYPE = {
    "house": 6.0, "apartments": 3 * FLOOR + 1, "dormitory": 4 * FLOOR + 1,
    "university": 3 * FLOOR + 1.5, "church": 11.0, "retail": 5.5, "civic": 9.0,
    "parking": 4 * FLOOR, "office": 3 * FLOOR + 1, "stadium": 20.0, "residential": 7.0,
    "commercial": 6.0, "tower": 25.0, "roof": 4.0, "carport": 3.0, "garage": 3.0,
    "shed": 3.0,
}

ROAD_WIDTH = {
    "primary": 14.0, "primary_link": 7.0, "secondary": 12.0, "secondary_link": 7.0,
    "tertiary": 10.0, "tertiary_link": 6.0, "residential": 8.0, "unclassified": 7.0,
    "service": 5.0, "living_street": 6.0,
}
PATH_WIDTH = {"footway": 2.4, "pedestrian": 6.0, "path": 2.0, "cycleway": 2.5, "steps": 2.4}

AREA_KIND = [
    (("natural", "water"), "water"), (("leisure", "swimming_pool"), "water"),
    (("leisure", "pitch"), "pitch"), (("leisure", "park"), "park"),
    (("landuse", "grass"), "grass"), (("landuse", "meadow"), "grass"),
    (("leisure", "garden"), "park"), (("amenity", "parking"), "parking"),
    (("highway", "pedestrian"), "plaza"), (("place", "square"), "plaza"),
]


def proj(lat, lon):
    return (round((lon - LON0) * KX, 1), round(-(lat - LAT0) * KZ, 1))


def ring_area(r):
    a = 0.0
    for i in range(len(r)):
        x1, z1 = r[i]
        x2, z2 = r[(i + 1) % len(r)]
        a += x1 * z2 - x2 * z1
    return a / 2


def clean_ring(pts):
    out = []
    for p in pts:
        if not out or math.hypot(p[0] - out[-1][0], p[1] - out[-1][1]) > 0.25:
            out.append(p)
    if len(out) > 1 and math.hypot(out[0][0] - out[-1][0], out[0][1] - out[-1][1]) < 0.25:
        out.pop()
    return out


def join_rings(segments):
    """Join open member ways of a multipolygon into closed rings (lists of node ids)."""
    segs = [list(s) for s in segments if len(s) > 1]
    rings = []
    while segs:
        cur = segs.pop(0)
        changed = True
        while cur[0] != cur[-1] and changed:
            changed = False
            for i, s in enumerate(segs):
                if s[0] == cur[-1]:
                    cur += s[1:]
                elif s[-1] == cur[-1]:
                    cur += s[::-1][1:]
                elif s[-1] == cur[0]:
                    cur = s[:-1] + cur
                elif s[0] == cur[0]:
                    cur = s[::-1][:-1] + cur
                else:
                    continue
                segs.pop(i)
                changed = True
                break
        if cur[0] == cur[-1] and len(cur) >= 4:
            rings.append(cur)
    return rings


def flat(ring):
    return [c for p in ring for c in p]


def centroid(r):
    a = ring_area(r)
    if abs(a) < 1e-6:
        return (sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r))
    cx = cz = 0.0
    for i in range(len(r)):
        x1, z1 = r[i]
        x2, z2 = r[(i + 1) % len(r)]
        f = x1 * z2 - x2 * z1
        cx += (x1 + x2) * f
        cz += (z1 + z2) * f
    return (round(cx / (6 * a), 1), round(cz / (6 * a), 1))


def building_height(tags, area):
    name = tags.get("name")
    try:
        if "height" in tags:
            return float(str(tags["height"]).split()[0])
        if "building:levels" in tags:
            return float(tags["building:levels"]) * FLOOR + 1.2
    except ValueError:
        pass
    if name in NAMED_LEVELS:
        return NAMED_LEVELS[name] * FLOOR + 1.2
    t = tags.get("building", "yes")
    if t in HEIGHT_BY_TYPE:
        return HEIGHT_BY_TYPE[t]
    if area < 60:
        return 3.5
    if area < 250:
        return 5.5
    if area < 1500:
        return 8.0
    return 11.0


def main(src, dst):
    data = json.load(open(src))
    nodes, ways, rels = {}, {}, []
    for e in data["elements"]:
        if e["type"] == "node":
            nodes[e["id"]] = e
        elif e["type"] == "way":
            ways.setdefault(e["id"], {}).update(e)
        else:
            rels.append(e)

    def ring_of(ids):
        return clean_ring([proj(nodes[i]["lat"], nodes[i]["lon"]) for i in ids if i in nodes])

    buildings, roads, paths, pois, trees, campus = [], [], [], [], [], []
    items = []          # small unnamed things worth showing: bike racks, drinking water, repair stations
    ITEM_KINDS = {'bicycle_parking', 'drinking_water', 'fountain', 'bicycle_repair_station', 'charging_station'}
    areas = {k: [] for k in ("water", "pitch", "park", "grass", "parking", "plaza")}
    in_relation = set()

    def add_building(tags, outer, holes, oid):
        if len(outer) < 3:
            return
        if ring_area(outer) < 0:
            outer = outer[::-1]
        holes = [h[::-1] if ring_area(h) > 0 else h for h in holes if len(h) >= 3]
        area = ring_area(outer)
        if area < 8:
            return
        b = {"p": flat(outer), "h": round(building_height(tags, area), 1),
             "t": tags.get("building", "yes"), "id": oid}
        if holes:
            b["holes"] = [flat(h) for h in holes]
        if "name" in tags:
            b["n"] = tags["name"]
        if tags.get("building:levels"):
            b["lv"] = 1
        if tags.get("amenity") == "university" or tags.get("building") in ("university", "dormitory"):
            b["u"] = 1
        buildings.append(b)
        if "name" in tags:
            pois.append({"n": tags["name"], "x": centroid(outer)[0], "z": centroid(outer)[1],
                         "k": "building", "b": len(buildings) - 1})

    for r in rels:
        tags = r.get("tags", {})
        outers = [m["ref"] for m in r.get("members", []) if m["type"] == "way" and m.get("role") != "inner"]
        inners = [m["ref"] for m in r.get("members", []) if m["type"] == "way" and m.get("role") == "inner"]
        o_rings = [ring_of(x) for x in join_rings([ways[w]["nodes"] for w in outers if w in ways])]
        i_rings = [ring_of(x) for x in join_rings([ways[w]["nodes"] for w in inners if w in ways])]
        if "building" in tags:
            for k, o in enumerate(o_rings):
                add_building(tags, o, i_rings if k == 0 else [], r["id"])
            in_relation.update(outers)
        elif tags.get("amenity") == "university":
            campus += [flat(o) for o in o_rings]

    for wid, w in ways.items():
        tags = w.get("tags")
        if not tags or wid in in_relation:
            continue
        ids = w.get("nodes", [])
        closed = len(ids) > 3 and ids[0] == ids[-1]
        if "building" in tags and closed:
            if tags.get("building") in ("roof", "carport") and "name" not in tags:
                tags = dict(tags, building="roof")
            add_building(tags, ring_of(ids), [], wid)
            continue
        if tags.get("amenity") == "university" and closed:
            campus.append(flat(ring_of(ids)))
            continue
        hw = tags.get("highway")
        if closed and (hw == "pedestrian" or tags.get("area") == "yes" or "highway" not in tags):
            for (k, v), kind in AREA_KIND:
                if tags.get(k) == v:
                    r = ring_of(ids)
                    if len(r) >= 3:
                        areas[kind].append(flat(r))
                    break
            if hw != "pedestrian":
                continue
        if hw in ROAD_WIDTH:
            pts = clean_ring([proj(nodes[i]["lat"], nodes[i]["lon"]) for i in ids if i in nodes])
            if len(pts) > 1:
                lanes = tags.get("lanes")
                wdt = ROAD_WIDTH[hw]
                if lanes and lanes.isdigit() and hw not in ("service",):
                    wdt = max(wdt, int(lanes) * 3.4 + 1.0)
                roads.append({"p": flat(pts), "w": round(wdt, 1), "k": hw,
                              **({"n": tags["name"]} if "name" in tags else {})})
        elif hw in PATH_WIDTH:
            pts = clean_ring([proj(nodes[i]["lat"], nodes[i]["lon"]) for i in ids if i in nodes])
            if len(pts) > 1:
                paths.append({"p": flat(pts), "w": PATH_WIDTH[hw], "k": hw})

    for n in nodes.values():
        t = n.get("tags")
        if not t:
            continue
        x, z = proj(n["lat"], n["lon"])
        if t.get("natural") == "tree":
            trees.append([x, z])
        elif "amenity" in t and "name" in t:
            pois.append({"n": t["name"], "x": x, "z": z, "k": t["amenity"]})
        if t.get("amenity") in ITEM_KINDS:
            items.append([t["amenity"], x, z])

    xs = [b["p"][i] for b in buildings for i in range(0, len(b["p"]), 2)]
    zs = [b["p"][i] for b in buildings for i in range(1, len(b["p"]), 2)]
    world = {
        "meta": {"lat0": LAT0, "lon0": LON0, "floor": FLOOR,
                 "bounds": [min(xs), min(zs), max(xs), max(zs)],
                 "source": "OpenStreetMap via Overpass API",
                 "timestamp": data.get("osm3s", {}).get("timestamp_osm_base"),
                 "attribution": "Map data (c) OpenStreetMap contributors, ODbL"},
        "campus": campus, "buildings": buildings, "roads": roads, "paths": paths,
        "areas": areas, "trees": trees, "pois": pois, "items": items,
    }
    json.dump(world, open(dst, "w"), separators=(",", ":"), ensure_ascii=False)
    print(f"items {len(items)}, buildings {len(buildings)} (named {sum('n' in b for b in buildings)}), roads {len(roads)}, "
          f"paths {len(paths)}, trees {len(trees)}, pois {len(pois)}, campus rings {len(campus)}, "
          + ", ".join(f"{k} {len(v)}" for k, v in areas.items()))
    print("bounds m", [round(v) for v in world["meta"]["bounds"]])


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
