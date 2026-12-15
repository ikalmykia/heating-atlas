import {optimize} from './model.js'; self.onmessage=e=>{try{self.postMessage({results:optimize(e.data.p,e.data.priority)})}catch(err){self.postMessage({error:err.message})}};
