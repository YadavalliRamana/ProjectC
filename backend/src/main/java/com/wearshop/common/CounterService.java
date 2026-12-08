package com.wearshop.common;

import org.bson.Document;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;

/** Atomic per-key sequences (invoice numbers, SKUs). */
@Service
public class CounterService {
    private final MongoTemplate mongo;

    public CounterService(MongoTemplate mongo) { this.mongo = mongo; }

    public long next(String key) {
        Document d = mongo.findAndModify(Query.query(Criteria.where("_id").is(key)),
                new Update().inc("seq", 1),
                FindAndModifyOptions.options().upsert(true).returnNew(true),
                Document.class, "counters");
        return ((Number) d.get("seq")).longValue();
    }
}
